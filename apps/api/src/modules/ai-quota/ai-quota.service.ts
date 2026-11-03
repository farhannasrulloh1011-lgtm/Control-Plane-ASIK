import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

const WINDOW_MS = 12 * 60 * 60 * 1000; // 12 jam rolling

@Injectable()
export class AiQuotaService {
  constructor(private prisma: PrismaService) {}

  private async getContext(code: string, fingerprint: string) {
    const license = await this.prisma.license.findUnique({ where: { code } });
    if (!license) throw new UnauthorizedException("LICENSE_NOT_FOUND");
    if (license.status === "SUSPENDED" || license.status === "EXPIRED") {
      throw new ForbiddenException(`LICENSE_${license.status}`);
    }
    const device = await this.prisma.device.findUnique({
      where: { licenseId_fingerprint: { licenseId: license.id, fingerprint } },
    });
    if (!device || !device.active) throw new NotFoundException("DEVICE_NOT_FOUND");
    return { license, device };
  }

  private async current(licenseId: string) {
    let quota = await this.prisma.aiQuota.findUnique({ where: { licenseId } });
    if (!quota) {
      quota = await this.prisma.aiQuota.create({ data: { licenseId, limit: 3 } });
    }
    if (Date.now() - quota.windowStart.getTime() >= WINDOW_MS) {
      quota = await this.prisma.aiQuota.update({
        where: { licenseId },
        data: { used: 0, windowStart: new Date() },
      });
    }
    const resetAt = new Date(quota.windowStart.getTime() + WINDOW_MS);
    return { ...quota, remaining: Math.max(0, quota.limit - quota.used), resetAt };
  }

  async status(code: string, fingerprint: string) {
    const { license } = await this.getContext(code, fingerprint);
    const q = await this.current(license.id);
    return { limit: q.limit, used: q.used, remaining: q.remaining, resetAt: q.resetAt.toISOString() };
  }

  async consume(code: string, fingerprint: string) {
    const { license } = await this.getContext(code, fingerprint);
    const q = await this.current(license.id);
    if (q.used >= q.limit) {
      throw new HttpException(
        { message: "AI_QUOTA_EXCEEDED", limit: q.limit, resetAt: q.resetAt.toISOString() },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const updated = await this.prisma.aiQuota.update({
      where: { licenseId: license.id },
      data: { used: { increment: 1 } },
    });
    return {
      limit: updated.limit,
      used: updated.used,
      remaining: Math.max(0, updated.limit - updated.used),
      resetAt: q.resetAt.toISOString(),
    };
  }

  async adminGet(licenseId: string) {
    const license = await this.prisma.license.findUnique({ where: { id: licenseId } });
    if (!license) throw new NotFoundException("LICENSE_NOT_FOUND");
    const q = await this.current(licenseId);
    return { limit: q.limit, used: q.used, remaining: q.remaining, resetAt: q.resetAt.toISOString() };
  }

  async adminSet(licenseId: string, limit: number, adminId: string, ip?: string) {
    const before = await this.prisma.aiQuota.findUnique({ where: { licenseId } });
    if (!before) {
      const license = await this.prisma.license.findUnique({ where: { id: licenseId } });
      if (!license) throw new NotFoundException("LICENSE_NOT_FOUND");
    }
    const after = await this.prisma.aiQuota.upsert({
      where: { licenseId },
      create: { licenseId, limit },
      update: { limit },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "SET_AI_QUOTA",
        entity: "License",
        entityId: licenseId,
        before: before as any,
        after: after as any,
        ip: ip || null,
      },
    });
    const q = await this.current(licenseId);
    return { limit: q.limit, used: q.used, remaining: q.remaining, resetAt: q.resetAt.toISOString() };
  }
}
