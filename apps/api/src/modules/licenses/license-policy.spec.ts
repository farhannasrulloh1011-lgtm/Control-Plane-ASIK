import { equal, match, rejects, throws } from "node:assert/strict";
import {
  LICENSE_VALIDITY_YEARS,
  LICENSE_WEBHOOK_VALIDITY_YEARS,
  addLicenseYears,
  buildLicenseCode,
  extendLicenseEndDate,
  generateUniqueLicenseCode,
  normalizeNpsn,
  resolveActivationEndDate,
} from "./license-policy";

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

async function main() {
  await test("normalizeNpsn menerima 8 digit", () => {
    equal(normalizeNpsn("12345678"), "12345678");
    equal(normalizeNpsn(" 12345678 "), "12345678");
  });

  await test("normalizeNpsn menolak format tidak valid", () => {
    for (const bad of ["1234567", "123456789", "ABCDEFGH", "12 345678", "", "1234abcd"]) {
      throws(() => normalizeNpsn(bad), /NPSN_INVALID/);
    }
  });

  await test("buildLicenseCode memakai format Rencana C", () => {
    const code = buildLicenseCode("12345678");
    match(code, /^ASIK-12345678-[0-9a-f]{4}-[0-9a-f]{4}$/);
  });

  await test("generateUniqueLicenseCode mengulang saat collision", async () => {
    const seen: string[] = [];
    const code = await generateUniqueLicenseCode("12345678", async (candidate) => {
      seen.push(candidate);
      return seen.length < 3; // 2 collision, ke-3 lolos
    });
    equal(seen.length, 3);
    equal(code, seen[2]);
    match(code, /^ASIK-12345678-[0-9a-f]{4}-[0-9a-f]{4}$/);
  });

  await test("generateUniqueLicenseCode gagal setelah maxAttempts", async () => {
    await rejects(
      () => generateUniqueLicenseCode("12345678", async () => true, 3),
      /CODE_GENERATION_FAILED/,
    );
  });

  await test("addLicenseYears stabil pada akhir bulan", () => {
    const base = new Date("2024-02-29T00:00:00.000Z");
    const next = addLicenseYears(base, 1);
    equal(next.toISOString().slice(0, 10), "2025-02-28");
  });

  await test("resolveActivationEndDate memakai max(now,endDate)+1 tahun", () => {
    const now = new Date("2026-11-30T00:00:00.000Z");
    const active = new Date("2027-01-15T00:00:00.000Z");
    const expired = new Date("2026-10-01T00:00:00.000Z");
    equal(resolveActivationEndDate(active, now, 1).toISOString().slice(0, 10), "2028-01-15");
    equal(resolveActivationEndDate(expired, now, 1).toISOString().slice(0, 10), "2027-11-30");
    equal(resolveActivationEndDate(null, now, 1).toISOString().slice(0, 10), "2027-11-30");
  });

  await test("extendLicenseEndDate menambah hari", () => {
    const base = new Date("2026-11-30T00:00:00.000Z");
    equal(extendLicenseEndDate(base, 30).toISOString().slice(0, 10), "2026-12-30");
  });

  await test("extendLicenseEndDate menolak days tidak valid", () => {
    const base = new Date("2026-11-30T00:00:00.000Z");
    throws(() => extendLicenseEndDate(base, 0), /EXTEND_DAYS_INVALID/);
    throws(() => extendLicenseEndDate(base, -1), /EXTEND_DAYS_INVALID/);
    throws(() => extendLicenseEndDate(base, 1.5), /EXTEND_DAYS_INVALID/);
  });

  await test("kebijakan aktivasi/webhook Rencana C = 1 tahun", () => {
    equal(LICENSE_VALIDITY_YEARS, 1);
    equal(LICENSE_WEBHOOK_VALIDITY_YEARS, 1);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
