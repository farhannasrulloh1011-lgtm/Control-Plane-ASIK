import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateLicenseDto } from "./dto/create-license.dto";
import { SuspendLicenseDto } from "./dto/suspend-license.dto";
import { ExtendLicenseDto } from "./dto/extend-license.dto";
import * as crypto from "crypto";

@Injectable()
export class LicensesService {
  constructor(private prisma: PrismaService) {}

  private genSegment(): string {
    return crypto.randomBytes(2).toString("hex").toUpperCase().slice(0, 4);
  }

  private genCode(): string {
    return `ASIK-${this.genSegment()}-${this.genSegment()}-${this.genSegment()}`;
  }

  private async uniqueCode(): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const code = this.genCode();
      const exists = await this.prisma.license.findUnique({ where: { code } });
      if (!exists) return code;
    }
    throw new BadRequestException("CODE_GENERATION_FAILED");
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
    const code = await this.uniqueCode();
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
    const license = await this.prisma.license.update({
      where: { id },
      data: { status: "ACTIVE" },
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
    const newEnd = new Date(before.endDate);
    newEnd.setDate(newEnd.getDate() + dto.days);
    const license = await this.prisma.license.update({
      where: { id },
      data: { endDate: newEnd },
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