import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { MailService } from "../../mail/mail.service";
import { env } from "../../config/env";
import * as crypto from "crypto";

type Provider = "midtrans" | "xendit";

interface PaymentEvent {
  number?: string;
  paid: boolean;
  amount?: number;
  paymentRef?: string;
  signature?: string;
  note: string;
}

function addMonth(base: Date): Date {
  const date = new Date(base);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return date;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

@Injectable()
export class PaymentWebhooksService {
  private readonly logger = new Logger(PaymentWebhooksService.name);

  constructor(
    private prisma: PrismaService,
    private mail: MailService,
  ) {}

  private midtransEvent(body: any): PaymentEvent {
    if (!env.MIDTRANS_SERVER_KEY) throw new ServiceUnavailableException("WEBHOOK_NOT_CONFIGURED");
    const orderId = String(body?.order_id || "");
    const statusCode = String(body?.status_code || "");
    const grossAmount = String(body?.gross_amount || "");
    if (!orderId || !statusCode || !grossAmount) throw new BadRequestException("INVALID_PAYLOAD");

    const expected = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${env.MIDTRANS_SERVER_KEY}`)
      .digest("hex");
    if (!body?.signature_key || !safeEqual(expected, String(body.signature_key))) {
      throw new UnauthorizedException("INVALID_SIGNATURE");
    }

    const paid =
      body.transaction_status === "settlement" ||
      (body.transaction_status === "capture" && body.fraud_status === "accept");

    return {
      number: orderId,
      paid,
      amount: Math.round(Number(grossAmount)),
      paymentRef: body.transaction_id ? String(body.transaction_id) : undefined,
      signature: String(body.signature_key),
      note: `midtrans:${body.transaction_status || "unknown"}`,
    };
  }

  private xenditEvent(body: any, headers: Record<string, any>): PaymentEvent {
    if (!env.XENDIT_CALLBACK_TOKEN) throw new ServiceUnavailableException("WEBHOOK_NOT_CONFIGURED");
    const token = headers?.["x-callback-token"];
    if (!token || !safeEqual(String(token), env.XENDIT_CALLBACK_TOKEN)) {
      throw new UnauthorizedException("INVALID_SIGNATURE");
    }

    const number = String(body?.external_id || "");
    if (!number) throw new BadRequestException("INVALID_PAYLOAD");

    return {
      number,
      paid: body.status === "PAID" || body.status === "SETTLED",
      amount: body.paid_amount != null ? Math.round(Number(body.paid_amount)) : undefined,
      paymentRef: body.id ? String(body.id) : undefined,
      signature: String(token),
      note: `xendit:${body.status || "unknown"}`,
    };
  }

  async handle(provider: Provider, body: any, headers: Record<string, any>, ip?: string) {
    const event = provider === "midtrans" ? this.midtransEvent(body) : this.xenditEvent(body, headers);

    try {
      const result = await this.applyPayment(provider, event, body, ip);
      await this.record(provider, body, event.signature, "processed");
      return { received: true, ...result };
    } catch (error) {
      await this.record(provider, body, event.signature, "failed");
      throw error;
    }
  }

  private async applyPayment(provider: Provider, event: PaymentEvent, body: any, ip?: string) {
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { number: event.number },
        include: {
          license: { include: { school: { select: { id: true, name: true, contactEmail: true } } } },
        },
      });
      if (!invoice) throw new NotFoundException("INVOICE_NOT_FOUND");
      if (invoice.status === "CANCELLED") throw new BadRequestException("INVOICE_CANCELLED");
      if (invoice.status === "PAID") return { duplicate: true as const, invoiceId: invoice.id };
      if (!event.paid) return { duplicate: false as const, paid: false as const, invoiceId: invoice.id };

      if (event.amount != null && event.amount !== invoice.amount) {
        throw new BadRequestException("AMOUNT_MISMATCH");
      }

      // Klaim atomik: hanya satu webhook yang boleh mengubah invoice menjadi PAID.
      const claim = await tx.invoice.updateMany({
        where: { id: invoice.id, status: { in: ["DRAFT", "SENT", "OVERDUE"] } },
        data: { status: "PAID", paidAt: now, paymentRef: event.paymentRef || invoice.paymentRef },
      });
      if (claim.count === 0) return { duplicate: true as const, invoiceId: invoice.id };

      const paidInvoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id } });

      // Perpanjang 1 bulan; mulai dari tanggal berakhir bila masih berlaku.
      const base = invoice.license.endDate > now ? invoice.license.endDate : now;
      const endDate = addMonth(base);
      const license = await tx.license.update({
        where: { id: invoice.licenseId },
        data: { status: "ACTIVE", endDate },
      });

      await tx.auditLog.create({
        data: {
          adminId: null,
          action: "PAYMENT",
          entity: "Invoice",
          entityId: paidInvoice.id,
          before: { invoice: invoice as any, license: { id: license.id, endDate: invoice.license.endDate } } as any,
          after: { invoice: paidInvoice as any, license: { id: license.id, endDate: license.endDate } } as any,
          ip: ip || null,
        },
      });

      return {
        duplicate: false as const,
        paid: true as const,
        invoice: paidInvoice,
        license,
        school: invoice.license.school,
        provider,
        licenseCode: invoice.license.code,
      };
    });

    if (updated.duplicate || !("license" in updated)) return updated;

    // Email kegagalan tidak boleh membatalkan pembayaran yang sudah tercatat.
    void this.mail
      .send({
        to: updated.school.contactEmail,
        subject: `Pembayaran diterima — ${updated.invoice.number}`,
        text:
          `Pembayaran invoice ${updated.invoice.number} sebesar Rp ${updated.invoice.amount.toLocaleString("id-ID")} diterima.\n` +
          `Lisensi ${updated.licenseCode} aktif sampai ${updated.license.endDate.toISOString().slice(0, 10)}.\n\nASIK Control Plane`,
      })
      .catch((error) => this.logger.warn(`Notifikasi email gagal: ${(error as Error).message}`));

    return {
      duplicate: false,
      paid: true,
      invoiceId: updated.invoice.id,
      licenseId: updated.license.id,
      endDate: updated.license.endDate.toISOString(),
    };
  }

  private async record(provider: Provider, body: any, signature: string | undefined, status: string) {
    try {
      await this.prisma.paymentWebhook.create({
        data: { provider, rawBody: body, signature: signature || null, status },
      });
    } catch (error) {
      this.logger.warn(`Gagal menyimpan raw webhook ${provider}: ${(error as Error).message}`);
    }
  }
}
