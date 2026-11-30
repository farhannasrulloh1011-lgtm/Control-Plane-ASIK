# Simulasi End-to-End (Phase 1)

Tidak membutuhkan Docker. Postgres dijalankan embedded via `embedded-postgres`.

## Langkah
1. `cp .env.example .env` (jika belum), lalu isi `JWT_SECRET`, `JWT_REFRESH_SECRET`,
   `JWT_LICENSE_SECRET` (masing-masing `openssl rand -hex 32`), dan `SEED_ADMIN_PASSWORD`.
2. `npm install`
3. Terminal 1 (database): `npm run db:dev`
   - Menjalankan Postgres embedded, migrate, dan seed super admin.
   - Tanpa `SEED_ADMIN_PASSWORD`, seed mencetak password acak sekali — catat nilainya.
4. Terminal 2 (API): `npm run build --workspace=apps/api && node apps/api/dist/main.js`
   - `.env` dimuat otomatis; API menolak start bila secret belum valid.
5. Terminal 3 (simulasi): `node scripts/simulate.mjs`
   - Skrip memakai `SEED_ADMIN_PASSWORD` dari `.env`.

## Yang disimulasikan
Login admin → buat sekolah → buat lisensi → aktivasi device → heartbeat → suspend lisensi → heartbeat (harus `readOnly: true`).

## Verifikasi manual
- `GET /schools` dengan Bearer token
- `GET /licenses` dengan Bearer token
- Heartbeat setelah suspend mengembalikan `readOnly: true` dan `status: "SUSPENDED"`

## Catatan
- Data tersimpan di folder `.pgdata` (di-gitignore). Hapus folder ini untuk reset.
- Jika port 5432 terpakai, set `PGPORT=5433` saat menjalankan `db:dev` dan sesuaikan `DATABASE_URL` di `.env`.
  `DIRECT_URL` (Prisma `directUrl` untuk `prisma migrate`) ikut disesuaikan; untuk `npm run db:dev`
  skrip sudah meng-override `DATABASE_URL` & `DIRECT_URL` ke DB embedded otomatis.
  API menolak start bila `DIRECT_URL` kosong (boleh sama dengan `DATABASE_URL`).
