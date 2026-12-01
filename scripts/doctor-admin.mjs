// Diagnostik login Control Plane: kenapa /auth/login balas 401 INVALID_CREDENTIALS.
//   node scripts/doctor-admin.mjs               -> periksa saja (read-only)
//   node scripts/doctor-admin.mjs --set-password -> setel ulang password admin dari SEED_ADMIN_PASSWORD
// Kredensial tidak pernah dicetak: URL DB disamarkan, password tidak ditampilkan.
import { createRequire } from "node:module";
import { LOCAL_DATABASE_URL, isLocalDbMode } from "./local-db.mjs";
import { hintsFor, errorText, redact } from "./db-hints.mjs";

const require = createRequire(import.meta.url);

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env opsional; kekurangan dilaporkan di bawah.
}

if (isLocalDbMode()) {
  process.env.DATABASE_URL = LOCAL_DATABASE_URL;
  process.env.DIRECT_URL = LOCAL_DATABASE_URL;
}

const { PrismaClient } = require("@prisma/client");
const argon2 = require("argon2");

const EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@asik.id";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;
const SET_PASSWORD = process.argv.includes("--set-password");
const MIN_LENGTH = 12;

function maskUrl(value) {
  if (!value) return "<tidak ada>";
  try {
    const u = new URL(value);
    const port = u.port || "(default)";
    return `${u.protocol}//${u.username || "?"}:***@${u.hostname}:${port}${u.pathname}`;
  } catch {
    return "BUKAN URL YANG VALID";
  }
}

function line(label, ok, detail = "") {
  const mark = ok === true ? "OK  " : ok === false ? "MAL " : "    ";
  console.log(`${mark} ${label}${detail ? ` -> ${detail}` : ""}`);
}

const prisma = new PrismaClient();

try {
  console.log("Target database:");
  line("mode", true, isLocalDbMode() ? "DB_LOCAL -> postgres embedded (.pgdata)" : "mengikuti DATABASE_URL di .env");
  line("DATABASE_URL (dipakai API & PrismaClient)", Boolean(process.env.DATABASE_URL), maskUrl(process.env.DATABASE_URL));
  line("DIRECT_URL (dipakai prisma migrate)", Boolean(process.env.DIRECT_URL), maskUrl(process.env.DIRECT_URL));
  console.log(
    "     `npm run db:dev` selalu memakai postgres embedded. API memakainya kalau:\n" +
      "     - `npm run dev:local` (DB_LOCAL=1), atau\n" +
      "     - DATABASE_URL di .env memang menunjuk localhost:5432/asik.\n",
  );

  if (/pooler\.supabase\.com/i.test(process.env.DATABASE_URL ?? "") && !/pgbouncer=true/i.test(process.env.DATABASE_URL ?? "")) {
    console.log("     Peringatan: DATABASE_URL memakai host pooler tanpa `?pgbouncer=true` " +
      "-> Prisma bisa gagal prepared statement (P2028) walau konek berhasil.\n");
  }

  const admins = await prisma.admin.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      mfaEnabled: true,
      mfaSecret: true,
      passwordHash: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  console.log(`Tabel Admin: ${admins.length} baris`);
  for (const a of admins) {
    console.log(
      `  - ${a.email} | role=${a.role} | active=${a.active} | mfaEnabled=${a.mfaEnabled} | ` +
        `hash=${a.passwordHash.slice(0, 10)}... | dibuat=${a.createdAt.toISOString()}`,
    );
  }
  if (admins.length === 0) {
    console.log("  (kosong) -> login apa pun pasti 401 INVALID_CREDENTIALS. Seed belum jalan di DB ini.");
  }

  const admin = admins.find((a) => a.email === EMAIL);
  console.log(`\nAkun yang dicoba login: ${EMAIL}`);
  if (!admin) {
    line("email ada di DB", false, "sebab 401: admin tidak ditemukan di database ini");
    console.log("     -> API menunjuk DB yang berbeda dari yang di-seed, atau email login salah.");
    process.exitCode = 1;
  } else {
    line("email ada di DB", true, admin.email);
    line("admin.active", admin.active, admin.active ? "boleh login" : "sebab 401: akun dinonaktifkan");
    if (admin.mfaEnabled) {
      line("mfaEnabled", true, admin.mfaSecret ? "login butuh kode TOTP (mfaRequired)" : "mfaEnabled=true tapi mfaSecret kosong -> MFA verify akan selalu gagal");
    }

    if (!PASSWORD) {
      console.log("\nSEED_ADMIN_PASSWORD kosong di .env -> tidak bisa memastikan password. Set nilainya lalu jalankan ulang.");
      process.exitCode = 1;
    } else {
      line(`password == SEED_ADMIN_PASSWORD`, await argon2.verify(admin.passwordHash, PASSWORD),
        "cocok: kalau masih 401, kemungkinan API jalan dengan DATABASE_URL lain");
      if (PASSWORD.length < MIN_LENGTH) {
        line("panjang password >= 12", false, "seed menolak nilai ini saat membuat/menyetel admin");
      }
    }
  }

  if (SET_PASSWORD) {
    if (!PASSWORD) {
      console.error("\n--set-password butuh SEED_ADMIN_PASSWORD di .env (min. 12 karakter).");
      process.exitCode = 1;
    } else if (PASSWORD.length < MIN_LENGTH) {
      console.error(`\n--set-password ditolak: SEED_ADMIN_PASSWORD hanya ${PASSWORD.length} karakter (min. ${MIN_LENGTH}).`);
      process.exitCode = 1;
    } else if (!admin) {
      const created = await prisma.admin.create({
        data: {
          email: EMAIL,
          name: "Super Admin",
          role: "SUPER_ADMIN",
          active: true,
          passwordHash: await argon2.hash(PASSWORD),
        },
      });
      console.log(`\nAdmin dibuat: ${created.email} (role SUPER_ADMIN, password dari SEED_ADMIN_PASSWORD).`);
    } else {
      await prisma.admin.update({
        where: { id: admin.id },
        data: { passwordHash: await argon2.hash(PASSWORD), active: true },
      });
      console.log(`\nPassword ${EMAIL} disetel ulang dari SEED_ADMIN_PASSWORD, active=true, sesi refresh dihapus.`);
      const { count } = await prisma.refreshSession.deleteMany({ where: { adminId: admin.id } });
      console.log(`Sesi lama dicabut: ${count}`);
    }
  }
} catch (e) {
  // Pesan Prisma kadang kosong di .message; ambil nama error + penyebab yang paling dalam.
  const raw = errorText(e);
  console.error("GAGAL mengakses database:", redact(raw).split("\n").filter(Boolean).slice(0, 6).join(" / "));
  const isLocal = /@localhost|@127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
  for (const hint of hintsFor(raw, isLocal)) console.error("  Saran:", hint);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
