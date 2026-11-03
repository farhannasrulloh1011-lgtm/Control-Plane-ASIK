import { ConflictException, Injectable, InternalServerErrorException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { PublicRegisterDto } from "./dto/register.dto";
import * as argon2 from "argon2";
import * as crypto from "crypto";
import { env } from "../../config/env";

// Aktor sistem untuk AuditLog: dibuat sekali (email internal), tidak bisa login.
const SYSTEM_ADMIN_EMAIL = "system@asik.internal";

@Injectable()
export class PublicRegisterService {
  constructor(private prisma: PrismaService) {}

  private async systemAdminId(): Promise<string> {
    const existing = await this.prisma.admin.findUnique({ where: { email: SYSTEM_ADMIN_EMAIL } });
    if (existing) return existing.id;
    // Password acak + active=false: hanya sebagai penerima AuditLog, bukan akun masuk.
    const created = await this.prisma.admin.create({
      data: {
        email: SYSTEM_ADMIN_EMAIL,
        name: "Registrasi Otomatis (Sistem)",
        passwordHash: await argon2.hash(crypto.randomBytes(32).toString("hex")),
        active: false,
        role: "SUPER_ADMIN",
      },
    });
    return created.id;
  }

  private genSegment(): string {
    return crypto.randomBytes(2).toString("hex").toUpperCase().slice(0, 4);
  }

  private async uniqueCode(): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const code = `ASIK-${this.genSegment()}-${this.genSegment()}-${this.genSegment()}`;
      const exists = await this.prisma.license.findUnique({ where: { code } });
      if (!exists) return code;
    }
    throw new InternalServerErrorException("CODE_GENERATION_FAILED");
  }

  async register(dto: PublicRegisterDto, ip?: string) {
    const existingSchool = await this.prisma.school.findUnique({ where: { npsn: dto.npsn } });
    if (existingSchool) {
      // Idempoten untuk retry: jangan buat duplikat sekolah/lisensi.
      throw new ConflictException("NPSN_ALREADY_EXISTS");
    }

    const adminId = await this.systemAdminId();
    const now = new Date();
    const trialDays = env.REGISTER_TRIAL_DAYS;
    const endDate = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

    const school = await this.prisma.school.create({
      data: {
        name: dto.schoolName,
        npsn: dto.npsn,
        address: dto.address,
        contactName: dto.operatorName,
        contactPhone: dto.phone,
        contactEmail: dto.email,
      },
    });

    const license = await this.prisma.license.create({
      data: {
        code: await this.uniqueCode(),
        schoolId: school.id,
        plan: "basic",
        status: "TRIAL",
        startDate: now,
        endDate,
        maxDevices: 1,
        priceMonthly: 0,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "PUBLIC_REGISTER",
        entity: "School+License",
        entityId: license.id,
        after: {
          schoolId: school.id,
          schoolName: school.name,
          npsn: school.npsn,
          licenseCode: license.code,
          status: license.status,
          endDate,
          operatorEmail: dto.email,
          ip,
        } as any,
        ip,
      },
    });

    return {
      schoolId: school.id,
      licenseCode: license.code,
      status: license.status,
      trialDays,
      endDate,
      // Aplikasi SPJ langsung lanjut POST /device/activate dengan kode ini — simpan untuk itu.
    };
  }
}
