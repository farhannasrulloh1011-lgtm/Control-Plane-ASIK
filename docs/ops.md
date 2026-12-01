# Operations

Deployment, backup, and monitoring notes. To be expanded.

## Mode database (penting untuk login admin)

Dua target database bisa hidup bersamaan, dan API harus menunjuk yang sama dengan tempat seed menulis:

| Mode | Siapa yang memakai | Target |
|---|---|---|
| Cloud/produksi (default) | `npm run dev`, `npm run start` | `DATABASE_URL` / `DIRECT_URL` di `.env` (mis. Supabase) |
| Lokal | `npm run dev:local` (set `DB_LOCAL=1`), selalu: `npm run db:dev` | postgres embedded `localhost:5432/asik`, data di `.pgdata` |

`DB_LOCAL=1` menimpa `DATABASE_URL` + `DIRECT_URL` sebelum validasi env (`apps/api/src/config/env.ts`).
Konstantanya dijaga sama di `scripts/local-db.mjs`.

## Cek cepat sebelum laporan "login gagal"

```bash
npm run doctor          # database mana yang dipakai API, isi tabel Admin, kecocokan SEED_ADMIN_PASSWORD
npm run doctor:local    # sama, tapi dipaksa ke postgres embedded (.pgdata)
```

Skrip read-only (kecuali `--set-password`) dan tidak pernah mencetak password atau URL lengkap.

## Supabase sebagai database produksi

Tiga hal yang membuat API tidak bisa login (semuanya terdeteksi `npm run doctor`):

| Gejala error | Penyebab | Perbaikan |
|---|---|---|
| `FATAL: (ENOTFOUND) tenant/user postgres.<ref> not found` | Connection pooling belum aktif / proyek di-pause / ref salah | Dashboard > Settings > Database > **Enable connection pooling**, atau pakai koneksi Direct |
| `password authentication failed` | Password DB diganti | Reset password DB, lalu perbarui `.env` |
| `P2028` / prepared statement | Port 6543 (transaction mode) tanpa flag | Tambahkan `?pgbouncer=true` (dan `&connection_limit=1`) ke `DATABASE_URL` |

Format yang benar (Project Settings > Database > Connection string):

```dotenv
# Session pooler / transaction pooler -> dipakai API (port 6543 = transaction)
DATABASE_URL=postgresql://postgres.<REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres?pgbouncer=true
# Direct connection -> dipakai `prisma migrate` (user biasa, bukan postgres.<REF>)
DIRECT_URL=postgresql://postgres:<PASSWORD>@db.<REF>.supabase.co:5432/postgres
```

Setelah `.env` benar:

```bash
npm run db:check               # koneksi + daftar tabel + isi Admin (tanpa menulis apa pun)
npm run db:bootstrap           # migrate deploy -> seed -> verifikasi jumlah baris
npm run admin:reset-password   # setel ulang password super admin dari SEED_ADMIN_PASSWORD
npm run dev                    # API + panel (tanpa DB_LOCAL, karena target = Supabase)
```

`scripts/bootstrap-db.mjs` tidak menghapus data: langkahnya hanya `$queryRaw select 1`,
daftar tabel `public`, `prisma migrate deploy`, `prisma db seed`, lalu hitung
`Admin`/`School`/`License`. Flag: `--check` (baca saja), `--skip-seed`.

Catatan: migrasi terakhir di repo adalah `20261103085527_add_ai_quota`. Kalau Supabase masih kosong,
`/auth/login` akan gagal bukan karena password tetapi karena tabelnya belum ada — cek dengan
`npm run doctor` (ia membedakan "koneksi gagal" dan "tabel Admin kosong").

## Setel ulang password super admin

```bash
# 1) isi SEED_ADMIN_PASSWORD di .env (min. 12 karakter)
npm run admin:reset-password              # cloud/produksi (.env)
DB_LOCAL=1 npm run admin:reset-password   # postgres embedded
```

Perintah ini menulis ulang hash argon2, `active = true`, dan mencabut seluruh `RefreshSession` akun itu.
Alternatif lama: `npx prisma db seed` (muat `.env` lalu `prisma/seed.js`).
`npm run prisma:seed` = `node prisma/seed.js` langsung dan **tidak** selalu memuat `.env`.
