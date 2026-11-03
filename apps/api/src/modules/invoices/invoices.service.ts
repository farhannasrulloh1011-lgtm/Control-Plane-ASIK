import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateInvoiceDto } from "./dto/create-invoice.dto";
import * as crypto from "crypto";

@Injectable()
export class InvoicesService {
  constructor(private prisma: PrismaService) {}

  private async uniqueNumber(): Promise<string> {
    const now = new Date();
    const period = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
    for (let i = 0; i < 10; i++) {
      const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
      const number = `INV-${period}-${suffix}`;
      const exists = await this.prisma.invoice.findUnique({ where: { number } });
      if (!exists) return number;
    }
    throw new BadRequestException("INVOICE_NUMBER_GENERATION_FAILED");
  }

  async findAll(params: {
    status?: string;
    schoolId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 20;
    const where: any = {};
    if (params.status) where.status = params.status.toUpperCase();
    if (params.schoolId) where.license = { schoolId: params.schoolId };
    if (params.search) {
      where.OR = [
        { number: { contains: params.search, mode: "insensitive" } },
        { paymentRef: { contains: params.search, mode: "insensitive" } },
        { license: { code: { contains: params.search, mode: "insensitive" } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          license: { select: { id: true, code: true, status: true, school: { select: { id: true, name: true, npsn: true } } } },
        },
      }),
    ]);
    return { total, page, limit, items };
  }

  async findOne(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        license: { select: { id: true, code: true, status: true, endDate: true, school: { select: { id: true, name: true, npsn: true } } } },
      },
    });
    if (!invoice) throw new NotFoundException("INVOICE_NOT_FOUND");
    return invoice;
  }

  async create(dto: CreateInvoiceDto, adminId: string, ip?: string) {
    const license = await this.prisma.license.findUnique({ where: { id: dto.licenseId } });
    if (!license) throw new NotFoundException("LICENSE_NOT_FOUND");

    const dueDate = new Date(dto.dueDate);
    if (Number.isNaN(dueDate.getTime())) throw new BadRequestException("INVALID_DUE_DATE");

    const invoice = await this.prisma.invoice.create({
      data: {
        number: await this.uniqueNumber(),
        licenseId: license.id,
        amount: dto.amount,
        status: "SENT",
        dueDate,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "CREATE",
        entity: "Invoice",
        entityId: invoice.id,
        before: null,
        after: invoice as any,
        ip: ip || null,
      },
    });
    return invoice;
  }

  async cancel(id: string, adminId: string, ip?: string) {
    const before = await this.prisma.invoice.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("INVOICE_NOT_FOUND");
    if (before.status === "PAID") throw new BadRequestException("INVOICE_ALREADY_PAID");
    if (before.status === "CANCELLED") throw new BadRequestException("INVOICE_ALREADY_CANCELLED");

    const invoice = await this.prisma.invoice.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "CANCEL",
        entity: "Invoice",
        entityId: invoice.id,
        before: before as any,
        after: invoice as any,
        ip: ip || null,
      },
    });
    return invoice;
  }
}
