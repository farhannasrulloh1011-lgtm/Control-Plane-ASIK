# Admin Panel (Next.js)

## Akses
- URL: http://localhost:3000
- Login: `admin@asik.id` dengan password yang di-set lewat `SEED_ADMIN_PASSWORD`
  (atau password acak yang dicetak sekali oleh `npm run db:dev`).
- Form login tidak lagi memuat kredensial default.

## Alur autentikasi
- `POST /auth/login` → jika akun mengaktifkan MFA, respons berisi `mfaRequired: true` + `mfaToken`
  (berlaku 5 menit) dan **tidak** menerbitkan token sesi.
- `POST /auth/register` → registrasi mandiri. Field: `name`, `email`, `password`
  (min. 8 karakter, wajib mengandung huruf & angka). Akun baru dibuat dengan role `SUPPORT`,
  langsung aktif, dan responsnya berisi token sesi (auto-login). Email duplikat → HTTP 409
  `EMAIL_ALREADY_REGISTERED`. Dibatasi 3 percobaan per menit per IP. Promosi role dilakukan
  SUPER_ADMIN secara manual.
- `POST /auth/mfa/verify` → butuh `mfaToken` (hasil login dengan password benar) + `code` TOTP.
- `POST /auth/refresh` → hanya menerima refresh token; setiap pemakaian merotasi token
  dan refresh token lama langsung dicabut.
- `POST /auth/logout` → mencabut refresh token yang dikirim.
- Login/MFA dibatasi 5 percobaan per menit per IP.

## Halaman
- `/login` — Login (mendukung MFA jika diaktifkan) + tab Daftar untuk registrasi akun baru
- `/dashboard` — Dashboard
- `/schools` — Daftar sekolah
- `/licenses` — Daftar lisensi + aksi suspend/reactivate (SUPER_ADMIN)
- `/invoices` — Daftar invoice, filter status, batalkan invoice (SUPER_ADMIN/FINANCE)
- `/invoices/new` — Buat invoice manual untuk satu lisensi
- `/audit` — Audit log (khusus SUPER_ADMIN), filter entity/action/tanggal

## Jalankan
```bash
cd apps/admin
npm run dev
```

API harus berjalan di http://localhost:4000. DB & API bisa dijalankan via `npm run db:dev` + `node apps/api/dist/main.js` di root Control Plane ASIK.
