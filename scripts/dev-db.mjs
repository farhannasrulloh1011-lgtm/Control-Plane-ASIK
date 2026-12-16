import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import { execSync } from "node:child_process";
import { LOCAL_DATABASE_URL } from "./local-db.mjs";

try {
  process.loadEnvFile?.(".env");
} catch {
  // .env opsional
}

const DATA_DIR = process.env.PGDATA_DIR || ".pgdata";
const PORT = Number(process.env.PGPORT || 5432);
const USER = "asik";
const PASSWORD = "asik";
const DB = "asik";

const pg = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
});

if (!fs.existsSync(DATA_DIR)) {
  console.log("Initialising embedded Postgres data dir...");
  await pg.initialise();
}

await pg.start();
try {
  await pg.createDatabase(DB);
  console.log(`Created database ${DB}`);
} catch (e) {
  console.log(`Database ${DB} already exists (ok)`);
}

const url = LOCAL_DATABASE_URL;
// Prisma `directUrl` memakai DIRECT_URL untuk `prisma migrate`. Arahkan ke DB embedded
// yang sama agar tidak salah menarget `.env` (mis. Supabase/prod) saat `npm run db:dev`.
// Sisi API juga harus diarahkan: gunakan `npm run dev:local` (DB_LOCAL=1).
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
console.log(`DATABASE_URL=${url}`);
console.log("Ingat: `npm run dev` biasa tetap memakai DATABASE_URL dari .env. Untuk dev lokal pakai `npm run dev:local`.");

console.log("Running prisma migrate deploy...");
execSync("npx prisma migrate deploy --schema=prisma/schema.prisma", { stdio: "inherit", env: process.env });
console.log("Running seed...");
try {
  execSync("node prisma/seed.js", { stdio: "inherit", env: process.env });
} catch (e) {
  console.log("Seed skipped/failed (may already exist)");
}

console.log("Embedded Postgres ready. Press Ctrl+C to stop.");
process.on("SIGINT", async () => {
  await pg.stop();
  process.exit(0);
});
// keep alive
await new Promise(() => {});