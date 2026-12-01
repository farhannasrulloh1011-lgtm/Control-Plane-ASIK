import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateLicenseDto } from "./dto/create-license.dto";
import { SuspendLicenseDto } from "./dto/suspend-license.dto";
import { ExtendLicenseDto } from "./dto/extend-license.dto";
import {
  extendLicenseEndDate,
  generateUniqueLicenseCode,
  resolveActivationEndDate,
} from "./license-policy";

@Injectable()
export class LicensesService {
  constructor(private prisma: PrismaService) {}

  private async uniqueCode(npsn: string): Promise<string> {
    return generateUniqueLicenseCode(npsn, async (code) =>
      Boolean(await this.prisma.license.findUnique({ where: { code }, select: { id: true } })),
    );
  }

  async findAll(params: { status?: string; schoolId?: string; search?: string; page?: number; limit?: number }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 20;
    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.schoolId) where.schoolId = params.schoolId;
    if (params.search) where.code = { contains: params.search, mode: "insensitive" };
    const [total, items] = await Promise.all([
      this.prisma.license.count({ where }),
      this.prisma.license.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { school: { select: { id: true, name: true, npsn: true } } },
      }),
    ]);
    return { total, page, limit, items };
  }

  async findOne(id: string) {
    const lic = await this.prisma.license.findUnique({
      where: { id },
      include: { school: true, devices: true },
    });
    if (!lic) throw new NotFoundException("LICENSE_NOT_FOUND");
    return lic;
  }

  async create(dto: CreateLicenseDto, adminId: string, ip?: string) {
    const school = await this.prisma.school.findUnique({ where: { id: dto.schoolId } });
    if (!school) throw new NotFoundException("SCHOOL_NOT_FOUND");
    const code = await this.uniqueCode(school.npsn);
    const license = await this.prisma.license.create({
      data: {
        code,
        schoolId: dto.schoolId,
        plan: dto.plan,
        status: "TRIAL",
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        maxDevices: dto.maxDevices ?? 1,
        graceDays: dto.graceDays ?? 7,
        priceMonthly: dto.priceMonthly ?? 0,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "CREATE",
        entity: "License",
        entityId: license.id,
        before: null,
        after: license as any,
        ip: ip || null,
      },
    });
    return license;
  }

  async suspend(id: string, dto: SuspendLicenseDto, adminId: string, ip?: string) {
    const before = await this.findOne(id);
    const license = await this.prisma.license.update({
      where: { id },
      data: { status: "SUSPENDED" },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "SUSPEND",
        entity: "License",
        entityId: license.id,
        before: before as any,
        after: { ...license, reason: dto.reason } as any,
        ip: ip || null,
      },
    });
    return license;
  }

  async reactivate(id: string, adminId: string, ip?: string) {
    const before = await this.findOne(id);
    // Rencana C: aktivasi -> ACTIVE + masa penggunaan 1 tahun.
    // Basis: max(now, endDate aktif sebelumnya) + 1 tahun.
    const endDate = resolveActivationEndDate(before.endDate);
    const license = await this.prisma.license.update({
      where: { id },
      data: { status: "ACTIVE", endDate },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "REACTIVATE",
        entity: "License",
        entityId: license.id,
        before: before as any,
        after: license as any,
        ip: ip || null,
      },
    });
    return license;
  }

  async extend(id: string, dto: ExtendLicenseDto, adminId: string, ip?: string) {
    const before = await this.findOne(id);
    const endDate = extendLicenseEndDate(before.endDate, dto.days);
    const license = await this.prisma.license.update({
      where: { id },
      data: { endDate },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "EXTEND",
        entity: "License",
        entityId: license.id,
        before: before as any,
        after: license as any,
        ip: ip || null,
      },
    });
    return license;
  }
}