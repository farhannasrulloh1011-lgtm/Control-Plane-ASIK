import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export interface AuditQuery {
  entity?: string;
  entityId?: string;
  adminId?: string;
  action?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  private parseDate(value: string | undefined, field: "from" | "to"): Date | undefined {
    if (!value) return undefined;
    // Tanggal tanpa jam (`YYYY-MM-DD`) mengikuti zona waktu server:
    // `from` = awal hari, `to` = akhir hari agar inklusif.
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const date = new Date(dateOnly ? `${value}T00:00:00` : value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`INVALID_${field.toUpperCase()}`);
    }
    if (dateOnly && field === "to") date.setHours(23, 59, 59, 999);
    return date;
  }

  private limitOf(limit?: number): number {
    if (!limit || !Number.isFinite(limit) || limit < 1) return DEFAULT_LIMIT;
    return Math.min(Math.trunc(limit), MAX_LIMIT);
  }

  async findAll(query: AuditQuery) {
    const from = this.parseDate(query.from, "from");
    const to = this.parseDate(query.to, "to");
    if (from && to && from > to) throw new BadRequestException("INVALID_DATE_RANGE");

    const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });

    const where = {
      ...(query.entity ? { entity: { equals: query.entity, mode: "insensitive" as const } } : {}),
      ...(query.action ? { action: { equals: query.action, mode: "insensitive" as const } } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.adminId ? { adminId: query.adminId } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { action: contains(query.search) },
              { entity: contains(query.search) },
              { entityId: contains(query.search) },
              { admin: { email: contains(query.search) } },
              { admin: { name: contains(query.search) } },
            ],
          }
        : {}),
    };

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: this.limitOf(query.limit),
      select: {
        id: true,
        adminId: true,
        action: true,
        entity: true,
        entityId: true,
        ip: true,
        createdAt: true,
        admin: { select: { id: true, email: true, name: true, role: true } },
      },
    });
  }
}
