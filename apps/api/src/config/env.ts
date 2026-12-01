import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

const WEAK_SECRETS = ["change-me", "change-me-license", "change_me", "secret", "changeme", "password"];

function secret(name: string) {
  return z
    .string({ required_error: `${name} wajib diisi` })
    .min(32, `${name} minimal 32 karakter (gunakan: openssl rand -hex 32)`)
    .refine((value) => !WEAK_SECRETS.includes(value.toLowerCase()), `${name} masih memakai nilai contoh`);
}

const schema = z
  .object({
    NODE_ENV: z.string().default("development"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
    // Prisma `directUrl` untuk `prisma migrate`; untuk runtime API boleh sama dengan DATABASE_URL.
    DIRECT_URL: z.string().min(1, "DIRECT_URL wajib diisi (boleh sama dengan DATABASE_URL)"),
    JWT_SECRET: secret("JWT_SECRET"),
    JWT_REFRESH_SECRET: secret("JWT_REFRESH_SECRET"),
    JWT_LICENSE_SECRET: secret("JWT_LICENSE_SECRET"),
    JWT_EXPIRES: z.string().default("15m"),
    REFRESH_EXPIRES: z.string().default("7d"),
    MFA_CHALLENGE_EXPIRES: z.string().default("5m"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    REGISTER_TRIAL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    // Registrasi mandiri akun admin (panel). Default mati: akun admin dibuat oleh
    // SUPER_ADMIN lewat /admins. Nyalakan hanya untuk dev lokal yang butuh cepat.
    ADMIN_SELF_REGISTER: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    CORS_ORIGINS: z.string().default("http://localhost:3000,http://localhost:5173"),
    MIDTRANS_SERVER_KEY: z.string().optional(),
    XENDIT_CALLBACK_TOKEN: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().default("ASIK Control Plane <no-reply@asik.id>"),
  })
  .refine(
    (value) => new Set([value.JWT_SECRET, value.JWT_REFRESH_SECRET, value.JWT_LICENSE_SECRET]).size === 3,
    { message: "JWT_SECRET, JWT_REFRESH_SECRET, dan JWT_LICENSE_SECRET harus berbeda satu sama lain" },
  );

function loadDotEnv() {
  if (process.env.DATABASE_URL && process.env.JWT_SECRET && process.env.DIRECT_URL) return;
  const load = (process as unknown as { loadEnvFile?: (path: string) => void }).loadEnvFile;
  if (typeof load !== "function") return;

  // `npm run dev` menjalankan workspace dari apps/api, sedangkan .env ada di root repo.
  const starts = [process.env.INIT_CWD, process.cwd()].filter(
    (dir, index, all): dir is string => !!dir && all.indexOf(dir) === index,
  );

  for (const start of starts) {
    let dir = start;
    for (;;) {
      const file = join(dir, ".env");
      if (existsSync(file)) {
        try {
          load.call(process, file);
        } catch {
          // .env opsional; kekurangan variabel dilaporkan oleh validasi di bawah.
        }
        if (process.env.DATABASE_URL && process.env.JWT_SECRET && process.env.DIRECT_URL) return;
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
}

loadDotEnv();

// DB_LOCAL=1 | true -> pakai postgres embedded dari `npm run db:dev` (abaikan DATABASE_URL/DIRECT_URL .env).
// Nilai harus sama dengan scripts/local-db.mjs. Ini yang mencegah API bertanya ke database lain
// saat akun admin hasil seed ada di database lokal (atau sebaliknya).
const LOCAL_DATABASE_URL = `postgresql://asik:asik@localhost:${Number(process.env.PGPORT || 5432)}/asik`;
if (/^(1|true)$/i.test(process.env.DB_LOCAL ?? "")) {
  process.env.DATABASE_URL = LOCAL_DATABASE_URL;
  process.env.DIRECT_URL = LOCAL_DATABASE_URL;
  console.log(`DB_LOCAL aktif -> database ${LOCAL_DATABASE_URL.replace(/:[^:@/]+@/, ":***@")}`);
}

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`);
  throw new Error(
    `Konfigurasi environment tidak valid:\n${details.join("\n")}\n` +
      "Salin .env.example ke .env lalu isi secret dengan nilai acak (openssl rand -hex 32).",
  );
}

export const env = parsed.data;

/** Origin yang boleh memanggil API dari browser. Pisahkan dengan koma di CORS_ORIGINS. */
export const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
