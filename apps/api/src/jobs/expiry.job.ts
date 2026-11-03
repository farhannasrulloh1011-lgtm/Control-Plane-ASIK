import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../mail/mail.service";

const REMINDER_DAYS = [7, 3, 1] as const;

@Injectable()
export class ExpiryJob {
  private readonly logger = new Logger(ExpiryJob.name);

  constructor(
    private prisma: PrismaService,
    private mail: MailService,
  ) {}

  @Cron("0 0 0 * * *", { timeZone: "Asia/Jakarta" })
  async handleExpiry() {
    const now = new Date();
    // ACTIVE/TRIAL past endDate -> GRACE
    const toGrace = await this.prisma.license.findMany({
      where: {
        status: { in: ["ACTIVE", "TRIAL"] },
        endDate: { lt: now },
      },
    });
    for (const l of toGrace) {
      await this.prisma.license.update({ where: { id: l.id }, data: { status: "GRACE" } });
    }

    // GRACE past endDate + graceDays -> READ_ONLY
    const graceLicenses = await this.prisma.license.findMany({ where: { status: "GRACE" } });
    for (const l of graceLicenses) {
      const limit = new Date(l.endDate);
      limit.setDate(limit.getDate() + l.graceDays);
      if (limit < now) {
        await this.prisma.license.update({ where: { id: l.id }, data: { status: "READ_ONLY" } });
      }
    }

    // Sesi refresh yang sudah lama kedaluwarsa tidak perlu disimpan selamanya.
    const prunedSessions = await this.prisma.refreshSession.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) } },
    });

    // Invoice SENT yang lewat jatuh tempo ditandai OVERDUE.
    const overdue = await this.prisma.invoice.updateMany({
      where: { status: "SENT", dueDate: { lt: now } },
      data: { status: "OVERDUE" },
    });

    this.logger.log(
      `Expiry job done: ${toGrace.length} moved to GRACE, ${prunedSessions.count} sesi lama dihapus, ` +
        `${overdue.count} invoice OVERDUE`,
    );
  }

  @Cron("0 5 0 * * *", { timeZone: "Asia/Jakarta" })
  async handleReminders() {
    const now = new Date();
    const ymd = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const todayUtc = Date.parse(`${ymd}T00:00:00.000Z`);

    const licenses = await this.prisma.license.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL", "GRACE"] } },
      include: { school: { select: { name: true, contactEmail: true } } },
    });

    let sent = 0;
    for (const license of licenses) {
      const endYmd = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(license.endDate);
      const daysLeft = Math.round((Date.parse(`${endYmd}T00:00:00.000Z`) - todayUtc) / 86_400_000);
      if (!REMINDER_DAYS.includes(daysLeft as (typeof REMINDER_DAYS)[number])) continue;

      const kind = `H${daysLeft}`;
      try {
        await this.prisma.reminderLog.create({
          data: { licenseId: license.id, kind, sentOn: new Date(todayUtc) },
        });
      } catch {
        continue; // sudah dikirim hari ini
      }

      const ok = await this.mail.send({
        to: license.school.contactEmail,
        subject: `Lisensi ASIK berakhir dalam ${daysLeft} hari`,
        text:
          `Lisensi ${license.code} untuk ${license.school.name} berakhir pada ` +
          `${endYmd} (${daysLeft} hari lagi).\n` +
          `Perpanjang lisensi agar aplikasi tetap dapat membuat LPJ baru.\n\nASIK Control Plane`,
      });
      if (ok) sent += 1;
    }

    this.logger.log(`Reminder job done: ${sent} email terkirim dari ${licenses.length} lisensi aktif`);
  }
}