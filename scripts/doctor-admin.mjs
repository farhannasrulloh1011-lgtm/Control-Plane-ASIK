// Diagnostik login Control Plane: kenapa /auth/login balas 401 INVALID_CREDENTIALS.
//   node scripts/doctor-admin.mjs               -> periksa saja (read-only)
//   node scripts/doctor-admin.mjs --set-password -> setel ulang password admin dari SEED_ADMIN_PASSWORD
// Kredensial tidak pernah dicetak: URL DB disamarkan, password tidak ditampilkan.
import { createRequire } from "node:module";
import { LOCAL_DATABASE_URL, isLocalDbMode } from "./local-db.mjs";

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

// Pesan error Supabase/Postgres yang paling sering muncul saat login CP gagal,
// dan apa yang harus diperbaiki. Cocok pada teks error mentah (sebelum disamarkan).
const HINTS = [
  [
    /tenant\/user .*not found/i,
    "Pooler tidak mengenal user `postgres.<ref>`. Aktifkan connection pooling " +
      "(Supabase Dashboard > Settings > Database > 'Enable connection pooling'), ATAU ubah ke koneksi " +
      "Direct: DATABASE_URL/DIRECT_URL = db.<ref>.supabase.co:5432 dengan user `postgres`. " +
      "Proyek yang di-pause/dihapus juga memunculkan pesan ini.",
  ],
  [/password authentication failed/i, "User/password salah untuk host ini (reset di Settings > Database)."],
  [/P2028|prepared statement/i, "Transaction pooling (port 6543) butuh `?pgbouncer=true` di DATABASE_URL."],
  [
    /Can't reach database server/i,
    "Host DB tidak menjawab. Kalau ini Supabase: pastikan proyek tidak di-pause, connection pooling " +
      "aktif, dan port sesuai (6543 = transaction pooler, 5432 = session pooler / Direct). " +
      "Coba jalankan query di SQL Editor dashboard untuk memastikan server hidup.",
  ],
  [/ECONNREFUSED/i, "Host hidup tapi port menolak koneksi (port/firewall salah)."],
  [/ENOTFOUND/i, "Nama host tidak ditemukan (ref/nama host salah ketik)."],
];

const LOCAL_HINT = [
  [/Can't reach database server|ECONNREFUSED/i, "Untuk postgres embedded: jalankan `npm run db:dev` lebih dulu (data di .pgdata)."],
];

function hintsFor(text, isLocal) {
  const set = isLocal ? [...HINTS, ...LOCAL_HINT] : HINTS;
  return set.filter(([re]) => re.test(text)).map(([, hint]) => hint);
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
  const parts = [e?.name, e?.code, e?.error?.message, e?.message].filter((x) => typeof x === "string" && x.trim());
  const seen = new Set();
  const text = parts
    .filter((x) => (seen.has(x) ? false : (seen.add(x), true)))
    .join(" | ")
    // Sembunyikan kredensial bila pesan mengandung URL koneksi.
    .replace(/\w+:\/\/[^\s"']+/g, "<URL disembunyikan>");
  console.error("GAGAL mengakses database:", text || "pesan error kosong (cek jaring/SSL, atau host DB tidak terjangkau)");
  const raw = [e?.message, e?.error?.message, String(e)].filter((x) => typeof x === "string").join(" ");
  const isLocal = /@localhost|@127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
  for (const hint of hintsFor(raw, isLocal)) console.error("  Saran:", hint);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
