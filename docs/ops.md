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

Aturan dari knowledge base Supabase: `tenant/user ... not found` hampir selalu **host atau username
yang salah — bukan password**. Jangan buru-buru reset password DB.

| Koneksi | Host | Username | Pakai untuk |
|---|---|---|---|
| **Direct** | `db.<REF>.supabase.co:5432` | `postgres` | paling andal; migrate dan runtime |
| **Shared pooler (session)** | `aws-<N>-<REGION>.pooler.supabase.com:5432` | `postgres.<REF>` | koneksi persisten |
| **Shared pooler (transaction)** | `aws-<N>-<REGION>.pooler.supabase.com:6543` | `postgres.<REF>` | serverless; wajib `?pgbouncer=true` |

`<N>` adalah **index klaster pooler**, bukan bagian nama region; satu region bisa punya lebih dari
satu klaster dan `aws-0` bukan default aman. Selalu **salin** string dari dialog *Connect*, jangan
rakit manual. Host `aws-0-ap-northeast-1...` yang membalas `tenant/user not found` di 6543 dan 5432
kemungkinan besar bukan milik proyek ini.

Peta error lain: `password authentication failed` = user/password DB salah; `P2028` = transaction
pooling tanpa `?pgbouncer=true`; `relation ... does not exist` = migrate belum dijalankan.

Konfigurasi untuk repo ini (`datasource` punya `url` + `directUrl`):

```dotenv
# Runtime API (Prisma Client) — transaction pooling butuh flag pgbouncer
DATABASE_URL=postgresql://postgres.<REF>:<PASSWORD>@aws-<N>-<REGION>.pooler.supabase.com:6543/postgres?pgbouncer=true
# `prisma migrate` — koneksi Direct (user biasa, tanpa .<REF>)
DIRECT_URL=postgresql://postgres:<PASSWORD>@db.<REF>.supabase.co:5432/postgres
```

Kalau tidak butuh pooling, cara paling sederhana: isi **keduanya** dengan koneksi Direct.

### Checklist proyek Supabase
- [ ] Status **Active** — free tier di-pause setelah ±1 minggu tanpa aktivitas (Resume di dashboard).
- [ ] Region `ap-southeast-1` (Singapore) paling dekat Indonesia; host pooler harus region yang sama.
- [ ] Password DB dicatat saat proyek dibuat — tidak ditampilkan lagi; pakai *Reset database password*.
- [ ] Shared pooler tidak menerima IPv6 — server IPv6-only pakai Direct.
- [ ] RLS tidak perlu diaktifkan: tabel buatan Prisma tidak punya policy, dan CP hanya akses via API.
- [ ] Jangan pakai `anon`/service key Supabase di browser; kredensial DB hanya ada di `.env` server.

Setelah `.env` benar:

```bash
npm run db:set-password        # tempel password DB (prompt tersembunyi) + tes koneksi seketika
npm run db:check               # koneksi + daftar tabel + isi Admin (tanpa menulis apa pun)
npm run db:bootstrap           # migrate deploy -> seed -> verifikasi jumlah baris
npm run admin:reset-password   # setel ulang password super admin dari SEED_ADMIN_PASSWORD
npm run dev                    # API + panel (tanpa DB_LOCAL, karena target = Supabase)
```

`scripts/bootstrap-db.mjs` tidak menghapus data: langkahnya hanya `$queryRaw select 1`,
daftar tabel `public`, `prisma migrate deploy`, `prisma db seed`, lalu hitung
`Admin`/`School`/`License`. Flag: `--check` (baca saja), `--skip-seed`.

Catatan: migrasi terakhir di repo adalah `20261103085527_add_ai_quota` (5 migrasi total).
`npm run db:check` membedakan "koneksi gagal" dan "tabel belum ada".

## Setel ulang password super admin

```bash
# 1) isi SEED_ADMIN_PASSWORD di .env (min. 12 karakter)
npm run admin:reset-password              # cloud/produksi (.env)
DB_LOCAL=1 npm run admin:reset-password   # postgres embedded
```

Perintah ini menulis ulang hash argon2, `active = true`, dan mencabut seluruh `RefreshSession` akun itu.
Alternatif lama: `npx prisma db seed` (muat `.env` lalu `prisma/seed.js`).
`npm run prisma:seed` = `node prisma/seed.js` langsung dan **tidak** selalu memuat `.env`.
