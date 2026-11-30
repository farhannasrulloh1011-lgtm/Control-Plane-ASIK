# ASIK Control Plane

Sistem web terpusat untuk manajemen lisensi, heartbeat, penagihan, dan audit aplikasi ASIK.

## Quick Start (dev)

```bash
cp .env.example .env
node -e "const c=require('crypto');for(const k of ['JWT_SECRET','JWT_REFRESH_SECRET','JWT_LICENSE_SECRET'])console.log(k+'='+c.randomBytes(32).toString('hex'))"
# salin tiga baris di atas ke .env, lalu:
npm install
npm run db:dev          # terminal 1: Postgres embedded + migrate + seed
npm run build --workspace=apps/api
node apps/api/dist/main.js  # terminal 2
node scripts/simulate.mjs   # terminal 3 (butuh SEED_ADMIN_PASSWORD di .env)
```

API menolak start jika `JWT_SECRET`, `JWT_REFRESH_SECRET`, atau `JWT_LICENSE_SECRET` kosong,
kurang dari 32 karakter, atau masih memakai nilai contoh — ini disengaja.
`DATABASE_URL` dan `DIRECT_URL` wajib diisi; `DIRECT_URL` (Prisma `directUrl` untuk `prisma migrate`)
boleh sama dengan `DATABASE_URL`, dan `npm run db:dev` mengarahkannya ke DB embedded otomatis.

Seed super admin: isi `SEED_ADMIN_PASSWORD` (min. 12 karakter) di `.env`, atau biarkan kosong
agar seed membuat password acak dan menampilkannya sekali di log. Email default: `admin@asik.id`.

## Struktur

Lihat `BLUEPRINT.md` section 4.

## Progres

Status pekerjaan terakhir, hasil uji, dan sisa task: `PROGRESS.md`.
Ringkasan serah-terima (runtime, konfigurasi, jebakan): `HANDOFF.md`.
