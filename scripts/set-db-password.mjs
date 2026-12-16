// Ganti password database di .env tanpa menampilkannya dan tanpa menuliskannya ke
// riwayat shell. Cara paling andal (paste dijamin jalan, input tersembunyi):
//
//   read -s "P?Password DB Supabase: " && SUPABASE_DB_PASSWORD="$P" npm run db:set-password
//
// Alternatif:
//   npm run db:set-password                                   # prompt tersembunyi bawaan
//   read -s P; echo "$P" | npm run db:set-password --stdin     # lewat pipe
//
// DATABASE_URL dan DIRECT_URL ditulis ulang dengan password baru (di-percent-encode),
// lalu dites langsung dengan `select 1`.
import { createRequire } from "node:module";
import readline from "node:readline";

const require = createRequire(import.meta.url);
const fs = require("node:fs");

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env opsional
}

const PATH = ".env";
const FROM_STDIN = process.argv.includes("--stdin");

function mask(urlString) {
  try {
    const u = new URL(urlString);
    return `${u.protocol}//${u.username}:***@${u.hostname}:${u.port || "-"}${u.pathname}${u.search}`;
  } catch {
    return "BUKAN URL YANG VALID";
  }
}

/** Bangun ulang URL dengan password baru; host/user/db/query dipertahankan apa adanya. */
function rebuild(urlString, password) {
  const u = new URL(urlString);
  const enc = encodeURIComponent(password);
  const auth = `${encodeURIComponent(u.username)}:${enc}`;
  const port = u.port ? `:${u.port}` : "";
  const query = u.search || "";
  return `${u.protocol}//${auth}@${u.hostname}${port}${u.pathname}${query}`;
}

/** Prompt tanpa echo. readline (cooked mode) supaya paste & Enter bekerja normal. */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const promptText = `${question}: `;
    let promptShown = false;
    rl._writeToOutput = (s) => {
      if (!promptShown) {
        promptShown = true;
        rl.output.write(promptText);
        return;
      }
      if (s.includes("\u001b")) return; // abaikan escape sequence (bracketed paste, tombol panah)
      rl.output.write(s.replace(/[^\r\n]/g, "*"));
    };
    rl.question(promptText, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function readLineFromPipe() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  for await (const line of rl) return line;
  return "";
}

async function getPassword() {
  const fromEnv = process.env.SUPABASE_DB_PASSWORD;
  if (fromEnv) {
    console.log("Mengambil password dari SUPABASE_DB_PASSWORD (tidak dicetak).");
    return fromEnv;
  }
  if (FROM_STDIN || !process.stdin.isTTY) {
    console.log("Mengambil password dari stdin (pipe).");
    return readLineFromPipe();
  }
  return askHidden(
    "Password DB Supabase (dari 'Reset database password', bukan password dashboard) - tempel lalu Enter",
  );
}

const txt0 = fs.readFileSync(PATH, "utf8");
const names = ["DATABASE_URL", "DIRECT_URL"].filter((n) => new RegExp(`^${n}=`, "m").test(txt0));
if (names.length === 0) {
  console.error("DATABASE_URL / DIRECT_URL tidak ada di .env — tidak mengubah apa pun.");
  process.exit(1);
}

console.log("Target saat ini:");
for (const n of names) console.log(`  ${n}: ${mask(txt0.match(new RegExp(`^${n}=(.*)$`, "m"))[1])}`);

const pass = await getPassword();
if (!pass || pass.length < 8) {
  console.error(`Password ${pass ? `terlalu pendek (${pass.length} karakter)` : "kosong"} — tidak mengubah apa pun.`);
  process.exit(1);
}
if (/[\r\n\t ]/.test(pass)) {
  console.error("Password memuat spasi/tab/baris baru — kemungkinan salah tempel. Tidak mengubah apa pun.");
  process.exit(1);
}

let txt = txt0;
const updated = {};
for (const n of names) {
  const old = txt.match(new RegExp(`^${n}=(.*)$`, "m"))[1].trim();
  try {
    updated[n] = rebuild(old, pass);
  } catch (e) {
    console.error(`${n} bukan URL valid (${e.message}) — tidak mengubah apa pun.`);
    process.exit(1);
  }
  txt = txt.replace(new RegExp(`^${n}=.*$`, "m"), `${n}=${updated[n]}`);
}
fs.writeFileSync(PATH, txt);
console.log("Tersimpan ke .env:");
for (const n of names) console.log(`  ${n}: ${mask(updated[n])}`);
if (/%[0-9A-Fa-f]{2}/.test(pass)) {
  console.log("Catatan: password-mu memuat pola %XX; nilai diperlakukan apa adanya (di-encode sekali).");
}

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient({ datasources: { db: { url: updated.DATABASE_URL || updated.DIRECT_URL } } });
try {
  await prisma.$queryRaw`select 1 as ok`;
  const [{ n }] = await prisma.$queryRaw`
    select count(*)::int as n from information_schema.tables where table_schema = 'public'`;
  console.log(`\nKONEK OK. Tabel di schema public: ${n}`);
  console.log(n === 0 ? "Langkah berikutnya: npm run db:bootstrap" : "Langkah berikutnya: npm run doctor");
} catch (e) {
  console.error("\nKONEK MASIH GAGAL:", String(e.message || e).split("\n").filter(Boolean).slice(0, 3).join(" / "));
  console.error("Cek: proyek Active? password dari Reset database password? host = db.<ref>.supabase.co?");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
