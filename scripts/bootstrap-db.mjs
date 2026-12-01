// Bootstrap database Control Plane dari nol (mis. proyek Supabase baru).
//   node scripts/bootstrap-db.mjs            -> cek koneksi, migrate deploy, seed
//   node scripts/bootstrap-db.mjs --check    -> hanya cek koneksi + isi tabel
//   DB_LOCAL=1 node scripts/bootstrap-db.mjs -> target postgres embedded (.pgdata)
// Tidak ada perintah penghapusan data di sini: `migrate deploy` hanya menambah/memperbarui schema.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { LOCAL_DATABASE_URL, isLocalDbMode } from "./local-db.mjs";
import { hintsFor, errorText, redact } from "./db-hints.mjs";

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env opsional
}

if (isLocalDbMode()) {
  process.env.DATABASE_URL = LOCAL_DATABASE_URL;
  process.env.DIRECT_URL = LOCAL_DATABASE_URL;
}

const CHECK_ONLY = process.argv.includes("--check");
const SKIP_SEED = process.argv.includes("--skip-seed");
const DATABASE_URL = process.env.DATABASE_URL || "";
const isLocal = /@localhost|@127\.0\.0\.1/.test(DATABASE_URL);

function mask(value) {
  if (!value) return "<tidak ada>";
  try {
    const u = new URL(value);
    return `${u.protocol}//${u.username || "?"}:***@${u.hostname}:${u.port || "(default)"}${u.pathname}${u.search}`;
  } catch {
    return "BUKAN URL YANG VALID";
  }
}

function step(n, title) {
  console.log(`\n[${n}] ${title}`);
}

function fail(err) {
  const raw = errorText(err);
  console.error("GAGAL:", redact(raw).split("\n").filter(Boolean).slice(0, 6).join(" / "));
  for (const hint of hintsFor(raw, isLocal)) console.error("  Saran:", hint);
  process.exit(1);
}

console.log("Target database:", isLocalDbMode() ? "DB_LOCAL -> postgres embedded" : "DATABASE_URL dari .env");
console.log("  ", mask(DATABASE_URL));
console.log("   DIRECT_URL:", mask(process.env.DIRECT_URL || ""));

const prisma = new PrismaClient();

step(1, "Koneksi");
try {
  await prisma.$queryRaw`select 1 as ok`;
  console.log("   OK: server menjawab.");
} catch (e) {
  fail(e);
}

step("1b", "Schema saat ini");
let tables = [];
try {
  const rows = await prisma.$queryRaw`
    select table_name from information_schema.tables
    where table_schema = 'public' order by table_name`;
  tables = rows.map((r) => r.table_name);
  console.log(tables.length ? `   ${tables.length} tabel: ${tables.join(", ")}` : "   (kosong) -> belum ada migrasi diterapkan.");
} catch (e) {
  console.log("   Tidak bisa membaca information_schema:", redact(errorText(e)).split("\n")[0]);
}

if (CHECK_ONLY) {
  if (tables.length) {
    try {
      const admins = await prisma.admin.findMany({ select: { email: true, role: true, active: true }, take: 10 });
      console.log(`\nAdmin (${admins.length} ditampilkan):`);
      for (const a of admins) console.log(`  - ${a.email} | ${a.role} | active=${a.active}`);
      if (!admins.length) console.log("  (tabel Admin kosong) -> jalankan tanpa --check untuk migrate + seed.");
    } catch (e) {
      console.log("   Cek tabel Admin gagal:", redact(errorText(e)).split("\n")[0]);
    }
  }
  await prisma.$disconnect();
  console.log("\nSelesai (--check).");
  process.exit(0);
}

step(2, "prisma migrate deploy");
try {
  execFileSync("npx", ["prisma", "migrate", "deploy", "--schema=prisma/schema.prisma"], {
    stdio: "inherit",
    env: process.env,
  });
} catch (e) {
  fail(e);
}

if (SKIP_SEED) {
  console.log("\n[3] Seed dilewati (--skip-seed).");
} else {
  step(3, "Seed admin (prisma db seed)");
  try {
    // `prisma db seed` memuat .env lalu menjalankan prisma/seed.js (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD).
    execFileSync("npx", ["prisma", "db", "seed"], { stdio: "inherit", env: process.env });
  } catch (e) {
    fail(e);
  }
}

step(4, "Verifikasi akhir");
try {
  const [admins, schools, licenses] = await Promise.all([
    prisma.admin.count(),
    prisma.school.count(),
    prisma.license.count(),
  ]);
  console.log(`   Admin=${admins} School=${schools} License=${licenses}`);
  if (admins === 0) {
    console.log("   Tidak ada akun admin -> set SEED_ADMIN_PASSWORD (min. 12 karakter) di .env lalu: npm run admin:reset-password");
  } else {
    console.log("   Login panel: cek email admin di atas + password SEED_ADMIN_PASSWORD di .env.");
  }
} catch (e) {
  fail(e);
} finally {
  await prisma.$disconnect();
}

console.log("\nBootstrap selesai. Jalankan: npm run dev  (API :4000 + panel :3000)");
