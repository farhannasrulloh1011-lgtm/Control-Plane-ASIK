import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateAdminDto } from "./dto/create-admin.dto";
import { SetAdminRoleDto } from "./dto/set-admin-role.dto";
import { ResetAdminPasswordDto } from "./dto/reset-admin-password.dto";
import * as argon2 from "argon2";

const PUBLIC_FIELDS = {
  id: true,
  email: true,
  name: true,
  role: true,
  active: true,
  mfaEnabled: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AdminsService {
  constructor(private prisma: PrismaService) {}

  async findAll(params: { role?: string; search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(params.limit) || 50));
    const where: any = {};
    if (params.role) where.role = params.role;
    if (params.search) {
      where.OR = [{ email: { contains: params.search, mode: "insensitive" } }, { name: { contains: params.search, mode: "insensitive" } }];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.admin.findMany({
        where,
        select: PUBLIC_FIELDS,
        orderBy: { createdAt: "asc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.admin.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const admin = await this.prisma.admin.findUnique({ where: { id }, select: PUBLIC_FIELDS });
    if (!admin) throw new NotFoundException("ADMIN_NOT_FOUND");
    return admin;
  }

  async create(dto: CreateAdminDto, actorId: string, ip?: string) {
    const exists = await this.prisma.admin.findUnique({ where: { email: dto.email } });
    if (exists) throw new BadRequestException("EMAIL_ALREADY_REGISTERED");
    const admin = await this.prisma.admin.create({
      data: {
        email: dto.email,
        name: dto.name,
        role: dto.role ?? "SUPPORT",
        active: true,
        passwordHash: await argon2.hash(dto.password),
      },
      select: PUBLIC_FIELDS,
    });
    await this.audit(actorId, "CREATE", admin.id, null, { ...admin, password: "(redacted)" }, ip);
    return admin;
  }

  async setRole(id: string, dto: SetAdminRoleDto, actorId: string, ip?: string) {
    const before = await this.findOne(id);
    // Jangan sampai tidak ada SUPER_ADMIN aktif tersisa.
    if (before.role === "SUPER_ADMIN" && dto.role !== "SUPER_ADMIN") {
      await this.assertNotLastSuperAdmin(id);
    }
    const admin = await this.prisma.admin.update({ where: { id }, data: { role: dto.role }, select: PUBLIC_FIELDS });
    await this.audit(actorId, "ROLE_CHANGE", id, { role: before.role }, { role: admin.role }, ip);
    return admin;
  }

  async setActive(id: string, active: boolean, actor: { id: string; role: string }, ip?: string) {
    if (!active && id === actor.id) throw new BadRequestException("CANNOT_DEACTIVATE_SELF");
    const before = await this.findOne(id);
    if (!active && before.role === "SUPER_ADMIN") await this.assertNotLastSuperAdmin(id);
    const admin = await this.prisma.admin.update({ where: { id }, data: { active }, select: PUBLIC_FIELDS });
    if (!active) await this.prisma.refreshSession.deleteMany({ where: { adminId: id } });
    await this.audit(actor.id, active ? "ACTIVATE" : "DEACTIVATE", id, { active: before.active }, { active }, ip);
    return admin;
  }

  async resetPassword(id: string, dto: ResetAdminPasswordDto, actorId: string, ip?: string) {
    const admin = await this.findOne(id);
    await this.prisma.admin.update({ where: { id }, data: { passwordHash: await argon2.hash(dto.password) } });
    // Sesi lama dicabut agar password lama tidak lagi dipakai lewat refresh token.
    const { count } = await this.prisma.refreshSession.deleteMany({ where: { adminId: id } });
    await this.audit(actorId, "PASSWORD_RESET", id, { email: admin.email }, { sessionsRevoked: count }, ip);
    return { id, email: admin.email, sessionsRevoked: count };
  }

  private async assertNotLastSuperAdmin(id: string) {
    const others = await this.prisma.admin.count({
      where: { role: "SUPER_ADMIN", active: true, id: { not: id } },
    });
    if (others === 0) throw new BadRequestException("LAST_SUPER_ADMIN");
  }

  private async audit(
    actorId: string,
    action: string,
    entityId: string,
    before: any,
    after: any,
    ip?: string,
  ) {
    await this.prisma.auditLog.create({
      data: { adminId: actorId, action, entity: "Admin", entityId, before, after, ip: ip || null },
    });
  }
}
