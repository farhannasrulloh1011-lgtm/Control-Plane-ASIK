import { BadRequestException, InternalServerErrorException } from "@nestjs/common";
import * as crypto from "crypto";

export const LICENSE_CODE_PREFIX = "ASIK";
export const LICENSE_VALIDITY_YEARS = 1;
export const LICENSE_WEBHOOK_VALIDITY_YEARS = 1;

export function normalizeNpsn(npsn: string): string {
  const normalized = String(npsn ?? "").trim();
  if (!/^\d{8}$/.test(normalized)) {
    throw new BadRequestException("NPSN_INVALID");
  }
  return normalized;
}

export function randomLicenseSegment(): string {
  // 4 hex lowercase acak (bukan turunan hardware/NPSN).
  return crypto.randomBytes(2).toString("hex").slice(0, 4);
}

export function buildLicenseCode(npsn: string): string {
  const safeNpsn = normalizeNpsn(npsn);
  return `${LICENSE_CODE_PREFIX}-${safeNpsn}-${randomLicenseSegment()}-${randomLicenseSegment()}`;
}

export async function generateUniqueLicenseCode(
  npsn: string,
  exists: (code: string) => Promise<boolean>,
  maxAttempts = 10,
): Promise<string> {
  for (let i = 0; i < maxAttempts; i++) {
    const code = buildLicenseCode(npsn);
    if (!(await exists(code))) return code;
  }
  throw new InternalServerErrorException("CODE_GENERATION_FAILED");
}

export function addLicenseYears(base: Date, years = LICENSE_VALIDITY_YEARS): Date {
  const date = new Date(base.getTime());
  const day = date.getDate();
  date.setFullYear(date.getFullYear() + years);
  // Stabilkan akhir bulan (mis. 29 Feb + 1 tahun -> 28 Feb).
  if (date.getDate() !== day) {
    date.setDate(0);
  }
  return date;
}

export function resolveActivationEndDate(
  currentEndDate: Date | null | undefined,
  now = new Date(),
  years = LICENSE_VALIDITY_YEARS,
): Date {
  const base =
    currentEndDate && currentEndDate.getTime() > now.getTime()
      ? currentEndDate
      : now;
  return addLicenseYears(base, years);
}

export function extendLicenseEndDate(currentEndDate: Date, days: number): Date {
  if (!Number.isInteger(days) || days < 1) {
    throw new BadRequestException("EXTEND_DAYS_INVALID");
  }
  const next = new Date(currentEndDate.getTime());
  next.setDate(next.getDate() + days);
  return next;
}
