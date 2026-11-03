import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

/**
 * Snapshot yang boleh disimpan di server pusat hanya konfigurasi sekolah.
 * Isi LPJ/BKU, nominal, dokumen hasil generate, dan kredensial tidak pernah masuk.
 */
const ALLOWED_KEYS = new Set([
  "data_sekolah",
  "profil_sekolah",
  "pejabat_sekolah",
  "data_guru",
  "data_tendik",
  "auth_user",
  "pengaturan_aplikasi",
  "notes",
  "spj_nomor_surat",
]);

// Klien spj-frontend memakai snake_case (`SYNC_KEYS`); camelCase tetap diterima
// agar payload versi lain tidak ditolak, lalu disimpan dalam bentuk snake_case.
const KEY_ALIASES: Record<string, string> = {
  dataSekolah: "data_sekolah",
  profilSekolah: "profil_sekolah",
  pejabatSekolah: "pejabat_sekolah",
  daftarGuru: "data_guru",
  daftar_guru: "data_guru",
  dataGuru: "data_guru",
  daftarTendik: "data_tendik",
  daftar_tendik: "data_tendik",
  dataTendik: "data_tendik",
  pengaturanAplikasi: "pengaturan_aplikasi",
};

const SENSITIVE_KEY = /pass(word)?|secret|token|api[-_]?key|credential|kredensial|pin$/i;
const MAX_SNAPSHOT_BYTES = 64 * 1024;
const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 500;

@Injectable()
export class SyncService {
  constructor(private prisma: PrismaService) {}

  private readOnlyFor(status: string): boolean {
    return !(status === "TRIAL" || status === "ACTIVE" || status === "GRACE");
  }

  private async getContext(code: string, fingerprint: string) {
    if (!code) throw new UnauthorizedException("LICENSE_CODE_REQUIRED");
    if (!fingerprint) throw new UnauthorizedException("DEVICE_FINGERPRINT_REQUIRED");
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

  /** Buang field sensitif dan batasi kedalaman/ukuran setiap nilai. */
  private scrub(value: unknown, depth = 0): unknown {
    if (depth > MAX_DEPTH) return undefined;
    if (Array.isArray(value)) {
      return value.slice(0, MAX_ARRAY_ITEMS).map((item) => this.scrub(item, depth + 1));
    }
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEY.test(key)) continue;
        const clean = this.scrub(item, depth + 1);
        if (clean !== undefined) out[key] = clean;
      }
      return out;
    }
    if (typeof value === "function" || typeof value === "symbol") return undefined;
    return value;
  }

  /** Terima hanya key whitelist, samakan nama camelCase/snake_case, lalu scrub. */
  private filterSnapshot(raw: Record<string, any>): { snapshot: Record<string, any>; rejected: string[] } {
    const snapshot: Record<string, any> = {};
    const rejected: string[] = [];

    for (const [key, value] of Object.entries(raw || {})) {
      const canonical = KEY_ALIASES[key] || key;
      if (!ALLOWED_KEYS.has(canonical)) {
        rejected.push(key);
        continue;
      }
      if (canonical === "auth_user") {
        if (!value || typeof value !== "object") continue;
        snapshot.auth_user = {
          name: (value as Record<string, unknown>).name,
          role: (value as Record<string, unknown>).role,
        };
        continue;
      }
      snapshot[canonical] = this.scrub(value);
    }

    const size = Buffer.byteLength(JSON.stringify(snapshot));
    if (size > MAX_SNAPSHOT_BYTES) {
      throw new PayloadTooLargeException("SNAPSHOT_TOO_LARGE");
    }
    return { snapshot, rejected };
  }

  async push(
    code: string,
    fingerprint: string,
    body: { snapshot: Record<string, any>; checksum?: string; appVersion?: string },
    appVersion?: string,
    ip?: string,
  ) {
    const { license, device } = await this.getContext(code, fingerprint);
    const { snapshot, rejected } = this.filterSnapshot(body.snapshot || {});

    if (Object.keys(snapshot).length === 0) {
      throw new BadRequestException(
        rejected.length
          ? `SNAPSHOT_KEYS_REJECTED: ${rejected.slice(0, 5).join(", ")}`
          : "SNAPSHOT_EMPTY",
      );
    }

    await this.prisma.syncSnapshot.create({
      data: {
        schoolId: license.schoolId,
        licenseId: license.id,
        deviceId: device.id,
        type: "push",
        payload: snapshot,
        checksum: body.checksum || null,
        appVersion: body.appVersion || appVersion || null,
        ip: ip || null,
      },
    });

    await this.prisma.device.update({
      where: { id: device.id },
      data: {
        lastHeartbeat: new Date(),
        appVersion: body.appVersion || appVersion || device.appVersion,
        lastIp: ip || null,
      },
    });

    return {
      success: true,
      message: "Snapshot konfigurasi tersimpan",
      storedKeys: Object.keys(snapshot),
      rejectedKeys: rejected.slice(0, 20),
      lastPush: new Date().toISOString(),
    };
  }

  async pull(code: string, fingerprint: string) {
    const { license, device } = await this.getContext(code, fingerprint);

    const [lastPush, lastPull] = await Promise.all([
      this.prisma.syncSnapshot.findFirst({
        where: { licenseId: license.id, deviceId: device.id, type: "push" },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.syncSnapshot.findFirst({
        where: { licenseId: license.id, deviceId: device.id, type: "pull" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Snapshot push terbaru dari device lain di lisensi yang sama, sejak pull terakhir device ini.
    const incoming = await this.prisma.syncSnapshot.findFirst({
      where: {
        licenseId: license.id,
        type: "push",
        deviceId: { not: device.id },
        createdAt: lastPull ? { gt: lastPull.createdAt } : undefined,
      },
      orderBy: { createdAt: "desc" },
    });

    // Filter ulang saat baca: baris lama mungkin dibuat sebelum whitelist berlaku.
    const rawUpdates = incoming ? (incoming.payload as Record<string, any>) : {};
    const updates = incoming ? this.filterSnapshot(rawUpdates).snapshot : {};

    await this.prisma.syncSnapshot.create({
      data: {
        schoolId: license.schoolId,
        licenseId: license.id,
        deviceId: device.id,
        type: "pull",
        payload: {},
        updates: updates as any,
        appVersion: device.appVersion,
      },
    });

    return {
      updates,
      updatesMeta: incoming
        ? {
            checksum: incoming.checksum,
            appVersion: incoming.appVersion,
            pushedAt: incoming.createdAt.toISOString(),
          }
        : null,
      lastPush: lastPush?.createdAt?.toISOString() || null,
      lastPull: new Date().toISOString(),
      license: {
        status: license.status,
        readOnly: this.readOnlyFor(license.status),
        endDate: license.endDate,
      },
    };
  }

  async status(code: string, fingerprint: string) {
    const { license, device } = await this.getContext(code, fingerprint);

    const [lastPush, lastPull] = await Promise.all([
      this.prisma.syncSnapshot.findFirst({
        where: { licenseId: license.id, deviceId: device.id, type: "push" },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.syncSnapshot.findFirst({
        where: { licenseId: license.id, deviceId: device.id, type: "pull" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return {
      connected: true,
      schoolId: license.schoolId,
      deviceId: device.id,
      licenseStatus: license.status,
      readOnly: this.readOnlyFor(license.status),
      lastPush: lastPush?.createdAt?.toISOString() || null,
      lastPull: lastPull?.createdAt?.toISOString() || null,
    };
  }
}
