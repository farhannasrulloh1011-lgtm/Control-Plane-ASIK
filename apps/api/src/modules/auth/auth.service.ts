import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../prisma/prisma.service";
import * as argon2 from "argon2";
import * as crypto from "crypto";
import { authenticator } from "otplib";
import { env } from "../../config/env";
import { LoginDto } from "./dto/login.dto";
import { MfaVerifyDto } from "./dto/mfa-verify.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";

const TOKEN_TYPE = { access: "access", refresh: "refresh", mfa: "mfa" } as const;
type TokenType = (typeof TOKEN_TYPE)[keyof typeof TOKEN_TYPE];

type AdminLike = { id: string; email: string; role: string };

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  private decode(token: string): any {
    return this.jwt.decode(token) as any;
  }

  private signAccessToken(admin: AdminLike) {
    return this.jwt.sign(
      { sub: admin.id, email: admin.email, role: admin.role, typ: TOKEN_TYPE.access },
      { secret: env.JWT_SECRET, expiresIn: env.JWT_EXPIRES as any },
    );
  }

  private async issueSession(admin: AdminLike) {
    const jti = crypto.randomUUID();
    const refreshToken = this.jwt.sign(
      { sub: admin.id, typ: TOKEN_TYPE.refresh, jti },
      { secret: env.JWT_REFRESH_SECRET, expiresIn: env.REFRESH_EXPIRES as any },
    );
    const expiresAt = new Date(this.decode(refreshToken).exp * 1000);
    await this.prisma.refreshSession.create({ data: { id: jti, adminId: admin.id, expiresAt } });
    return { accessToken: this.signAccessToken(admin), refreshToken };
  }

  private verifyToken(token: string, secret: string, expected: TokenType) {
    let payload: any;
    try {
      payload = this.jwt.verify(token, { secret });
    } catch {
      throw new UnauthorizedException("INVALID_CREDENTIALS");
    }
    // Token bertipe lain (mis. access token dipakai sebagai refresh) ditolak.
    if (!payload || payload.typ !== expected) throw new UnauthorizedException("INVALID_CREDENTIALS");
    return payload;
  }

  async login(dto: LoginDto) {
    const admin = await this.prisma.admin.findUnique({ where: { email: dto.email } });
    if (!admin || !admin.active) throw new UnauthorizedException("INVALID_CREDENTIALS");
    const ok = await argon2.verify(admin.passwordHash, dto.password);
    if (!ok) throw new UnauthorizedException("INVALID_CREDENTIALS");

    if (admin.mfaEnabled) {
      // Tantangan MFA hanya terbit setelah password terbukti benar.
      const mfaToken = this.jwt.sign(
        { sub: admin.id, typ: TOKEN_TYPE.mfa },
        { secret: env.JWT_SECRET, expiresIn: env.MFA_CHALLENGE_EXPIRES as any },
      );
      return { mfaRequired: true, mfaToken };
    }
    return { mfaRequired: false, ...(await this.issueSession(admin)) };
  }

  async verifyMfa(dto: MfaVerifyDto) {
    const payload = this.verifyToken(dto.mfaToken, env.JWT_SECRET, TOKEN_TYPE.mfa);
    const admin = await this.prisma.admin.findUnique({ where: { id: payload.sub } });
    if (!admin || !admin.active || !admin.mfaEnabled || !admin.mfaSecret) {
      throw new UnauthorizedException("INVALID_CREDENTIALS");
    }
    const valid = authenticator.check(dto.code, admin.mfaSecret);
    if (!valid) throw new UnauthorizedException("INVALID_CREDENTIALS");
    return { mfaRequired: false, ...(await this.issueSession(admin)) };
  }

  // Registrasi mandiri: dibatasi env ADMIN_SELF_REGISTER (default mati). Akun yang dibuat
  // lewat jalur ini selalu role SUPPORT (bukan SUPER_ADMIN). Promosi role dilakukan
  // SUPER_ADMIN lewat PUT /admins/:id/role.
  async register(dto: RegisterDto) {
    if (!env.ADMIN_SELF_REGISTER) throw new ForbiddenException("SELF_REGISTER_DISABLED");
    const exists = await this.prisma.admin.findUnique({ where: { email: dto.email } });
    if (exists) throw new ConflictException("EMAIL_ALREADY_REGISTERED");

    const passwordHash = await argon2.hash(dto.password);
    const admin = await this.prisma.admin.create({
      data: { email: dto.email, name: dto.name, passwordHash },
    });
    return { mfaRequired: false, ...(await this.issueSession(admin)) };
  }

  // Probe sesi untuk panel/website: membuktikan access token masih berlaku DAN
  // admin-nya masih aktif (JwtStrategy sudah menolak token basi/nonaktif).
  async me(adminId: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      select: { id: true, email: true, name: true, role: true, active: true, mfaEnabled: true, createdAt: true },
    });
    if (!admin || !admin.active) throw new UnauthorizedException("INVALID_CREDENTIALS");
    return admin;
  }

  async refresh(dto: RefreshDto) {
    const payload = this.verifyToken(dto.refreshToken, env.JWT_REFRESH_SECRET, TOKEN_TYPE.refresh);
    const session = await this.prisma.refreshSession.findUnique({ where: { id: payload.jti } });
    if (!session) throw new UnauthorizedException("INVALID_CREDENTIALS");

    if (session.revokedAt) {
      // Token lama dipakai ulang: kemungkinan dicuri, matikan seluruh sesi admin tersebut.
      await this.prisma.refreshSession.updateMany({
        where: { adminId: session.adminId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException("INVALID_CREDENTIALS");
    }

    const admin = await this.prisma.admin.findUnique({ where: { id: session.adminId } });
    if (!admin || !admin.active) throw new UnauthorizedException("INVALID_CREDENTIALS");

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      throw new UnauthorizedException("INVALID_CREDENTIALS");
    }

    const next = await this.issueSession(admin);
    await this.prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), replacedById: this.decode(next.refreshToken).jti },
    });
    return next;
  }

  async logout(dto: RefreshDto) {
    try {
      const payload = this.verifyToken(dto.refreshToken, env.JWT_REFRESH_SECRET, TOKEN_TYPE.refresh);
      await this.prisma.refreshSession.updateMany({
        where: { id: payload.jti, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Logout tidak boleh membocorkan apakah token valid; hasilnya selalu sama.
    }
    return { success: true };
  }

}
