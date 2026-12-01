// Satu sumber kebenaran untuk URL postgres embedded yang dipakai `npm run db:dev`.
// Nilai ini HARUS sama dengan LOCAL_DATABASE_URL di apps/api/src/config/env.ts (DB_LOCAL=1).
export const LOCAL_DB = {
  user: "asik",
  password: "asik",
  database: "asik",
  port: Number(process.env.PGPORT || 5432),
  dataDir: process.env.PGDATA_DIR || ".pgdata",
};

export const LOCAL_DATABASE_URL =
  `postgresql://${LOCAL_DB.user}:${LOCAL_DB.password}@localhost:${LOCAL_DB.port}/${LOCAL_DB.database}`;

/** DB_LOCAL=1 | true -> pakai postgres embedded, abaikan DATABASE_URL dari .env. */
export function isLocalDbMode() {
  return /^(1|true)$/i.test(process.env.DB_LOCAL ?? "");
}
