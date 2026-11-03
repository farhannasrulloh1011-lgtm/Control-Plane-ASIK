import { Injectable, UnauthorizedException, ForbiddenException, NotFoundException, BadRequestException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../prisma/prisma.service";
import { env } from "../../config/env";

@Injectable()
export class DevicesService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  private readOnlyFor(status: string): boolean {
    return !(status === "TRIAL" || status === "ACTIVE" || status === "GRACE");
  }

  private async getLicenseByCode(code: string) {
    if (!code) throw new UnauthorizedException("LICENSE_CODE_REQUIRED");
    const license = await this.prisma.license.findUnique({ where: { code } });
    if (!license) throw new UnauthorizedException("LICENSE_NOT_FOUND");
    return license;
  }

  async adminList(licenseId?: string) {
    return this.prisma.device.findMany({
      where: licenseId ? { licenseId } : undefined,
      orderBy: { createdAt: "asc" },
    });
  }

  async adminDeactivate(id: string, adminId: string, ip?: string) {
    const before = await this.prisma.device.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("DEVICE_NOT_FOUND");
    const device = await this.prisma.device.update({
      where: { id },
      data: { active: false },
    });
    await this.prisma.auditLog.create({
      data: {
        adminId,
        action: "DEACTIVATE",
        entity: "Device",
        entityId: device.id,
        before: before as any,
        after: device as any,
        ip: ip || null,
      },
    });
    return device;
  }

  async activate(code: string, fingerprint: string, dto: any, appVersion: string, ip?: string) {
    const license = await this.getLicenseByCode(code);
    if (license.status === "SUSPENDED" || license.status === "EXPIRED") {
      throw new ForbiddenException(`LICENSE_${license.status}`);
    }
    const activeCount = await this.prisma.device.count({
      where: { licenseId: license.id, active: true },
    });
    const existing = await this.prisma.device.findUnique({
      where: { licenseId_fingerprint: { licenseId: license.id, fingerprint } },
    });
    if (!existing && activeCount >= license.maxDevices) {
      throw new ForbiddenException("DEVICE_LIMIT_REACHED");
    }
    const device = existing
      ? await this.prisma.device.update({
          where: { id: existing.id },
          data: { appVersion, lastIp: ip || null, active: true },
        })
      : await this.prisma.device.create({
          data: {
            schoolId: license.schoolId,
            licenseId: license.id,
            fingerprint,
            appVersion,
            lastIp: ip || null,
          },
        });

    const validUntil = new Date(license.endDate);
    if (license.status === "GRACE") {
      validUntil.setDate(validUntil.getDate() + license.graceDays);
    }
    const token = this.jwt.sign(
      { deviceId: device.id, licenseId: license.id, schoolId: license.schoolId },
      { secret: env.JWT_LICENSE_SECRET, expiresIn: "30d" } as any,
    );
    return {
      licenseToken: token,
      status: license.status,
      validUntil: validUntil.toISOString(),
      readOnly: this.readOnlyFor(license.status),
    };
  }

  async heartbeat(code: string, fingerprint: string, dto: any, appVersion: string, ip?: string) {
    const license = await this.getLicenseByCode(code);
    if (!fingerprint) throw new UnauthorizedException("DEVICE_FINGERPRINT_REQUIRED");
    const device = await this.prisma.device.findUnique({
      where: { licenseId_fingerprint: { licenseId: license.id, fingerprint } },
    });
    if (!device || !device.active) throw new NotFoundException("DEVICE_NOT_FOUND");

    await this.prisma.device.update({
      where: { id: device.id },
      data: { appVersion, lastHeartbeat: new Date(), lastIp: ip || null },
    });
    await this.prisma.heartbeat.create({
      data: {
        deviceId: device.id,
        appVersion,
        status: dto.status || "ok",
        lastSync: dto.lastSync ? new Date(dto.lastSync) : null,
        errorSummary: dto.errorSummary || null,
        payload: dto,
      },
    });

    const validUntil = new Date(license.endDate);
    if (license.status === "GRACE") {
      validUntil.setDate(validUntil.getDate() + license.graceDays);
    }
    return {
      status: license.status,
      readOnly: this.readOnlyFor(license.status),
      validUntil: validUntil.toISOString(),
      serverTime: new Date().toISOString(),
    };
  }

  async events(code: string, fingerprint: string, events: any[]) {
    const license = await this.getLicenseByCode(code);
    if (!fingerprint) throw new UnauthorizedException("DEVICE_FINGERPRINT_REQUIRED");
    const device = await this.prisma.device.findUnique({
      where: { licenseId_fingerprint: { licenseId: license.id, fingerprint } },
    });
    // accept even if device not found? Require device
    if (!device) throw new NotFoundException("DEVICE_NOT_FOUND");
    let accepted = 0;
    for (const e of events) {
      await this.prisma.usageEvent.create({
        data: {
          schoolId: license.schoolId,
          deviceId: device.id,
          type: e.type,
          payload: e.payload || {},
          occurredAt: new Date(e.occurredAt),
        },
      });
      accepted++;
    }
    return { accepted };
  }
}