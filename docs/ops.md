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

## Setel ulang password super admin

```bash
# 1) isi SEED_ADMIN_PASSWORD di .env (min. 12 karakter)
npm run admin:reset-password              # cloud/produksi (.env)
DB_LOCAL=1 npm run admin:reset-password   # postgres embedded
```

Perintah ini menulis ulang hash argon2, `active = true`, dan mencabut seluruh `RefreshSession` akun itu.
Alternatif lama: `npx prisma db seed` (muat `.env` lalu `prisma/seed.js`).
`npm run prisma:seed` = `node prisma/seed.js` langsung dan **tidak** selalu memuat `.env`.
