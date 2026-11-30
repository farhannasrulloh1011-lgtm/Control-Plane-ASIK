import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateSchoolDto } from "./dto/create-school.dto";
import { UpdateSchoolDto } from "./dto/update-school.dto";

@Injectable()
export class SchoolsService {
  constructor(private prisma: PrismaService) {}

  async findAll(params: { search?: string; status?: string; page?: number; limit?: number }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit = params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 20;
    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: "insensitive" } },
        { npsn: { contains: params.search, mode: "insensitive" } },
      ];
    }
    const [total, items] = await Promise.all([
      this.prisma.school.count({ where }),
      this.prisma.school.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
    ]);
    return { total, page, limit, items };
  }

  async findOne(id: string) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException("SCHOOL_NOT_FOUND");
    return school;
  }

  async create(dto: CreateSchoolDto, adminId: string, ip?: string) {
    const existing = await this.prisma.school.findUnique({ where: { npsn: dto.npsn } });
    if (existing) throw new BadRequestException("NPSN_ALREADY_EXISTS");
    const school = await this.prisma.school.create({ data: dto as any });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "CREATE",
        entity: "School",
        entityId: school.id,
        before: null,
        after: school as any,
        ip: ip || null,
      },
    });
    return school;
  }

  async update(id: string, dto: UpdateSchoolDto, adminId: string, ip?: string) {
    const before = await this.findOne(id);
    const school = await this.prisma.school.update({ where: { id }, data: dto as any });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "UPDATE",
        entity: "School",
        entityId: school.id,
        before: before as any,
        after: school as any,
        ip: ip || null,
      },
    });
    return school;
  }

  async remove(id: string, adminId: string, ip?: string) {
    const before = await this.findOne(id);
    const licenses = await this.prisma.license.findMany({ where: { schoolId: id }, select: { id: true } });
    const licenseIds = licenses.map((l) => l.id);
    const devices = await this.prisma.device.findMany({ where: { schoolId: id }, select: { id: true } });
    const deviceIds = devices.map((d) => d.id);

    await this.prisma.$transaction([
      this.prisma.heartbeat.deleteMany({ where: { deviceId: { in: deviceIds } } }),
      this.prisma.usageEvent.deleteMany({ where: { schoolId: id } }),
      this.prisma.syncSnapshot.deleteMany({ where: { schoolId: id } }),
      this.prisma.aiQuota.deleteMany({ where: { licenseId: { in: licenseIds } } }),
      this.prisma.reminderLog.deleteMany({ where: { licenseId: { in: licenseIds } } }),
      this.prisma.invoice.deleteMany({ where: { licenseId: { in: licenseIds } } }),
      this.prisma.device.deleteMany({ where: { schoolId: id } }),
      this.prisma.license.deleteMany({ where: { schoolId: id } }),
      this.prisma.school.delete({ where: { id } }),
    ]);

    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "DELETE",
        entity: "School",
        entityId: id,
        before: before as any,
        after: null,
        ip: ip || null,
      },
    });
    return { deleted: true, id };
  }

  async removeMany(ids: string[], adminId: string, ip?: string) {
    const results: { id: string; deleted: boolean; error?: string }[] = [];
    for (const id of ids) {
      try {
        await this.remove(id, adminId, ip);
        results.push({ id, deleted: true });
      } catch (e: any) {
        results.push({ id, deleted: false, error: e.message || "Gagal hapus" });
      }
    }
    return { results, deleted: results.filter((r) => r.deleted).length };
  }
}
