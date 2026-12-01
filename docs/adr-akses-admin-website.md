# ADR: Akses CP ASIK dari Website Publik

**Tanggal:** 2026-12-01
**Status:** Diajukan — menunggu keputusan owner (4 pertanyaan di bagian akhir)
**Konteks produk:** `BLUEPRINT.md` §1 (admin ke `admin.asik.id`, device ke `api.asik.id`), `PROGRESS.md` §5 butir 0.

## Konteks

Owner mengembangkan satu website publik. Di website itu:

1. Publik/Calon pengguna mengunduh aplikasi ASIK (landing + download + registrasi trial).
2. Admin juga bisa masuk ke Control Plane (panel lisensi/sekolah/invoice/audit).

Belum diputuskan apakah (2) hanya berupa tautan ke panel, atau form login panel memang tinggal di
website. Keputusan ini menentukan bentuk perbaikan sesi admin (lihat `PROGRESS.md` §2.10 dan §5).

## Opsi

### Pola 1 — Jembatan (redirect ke panel)
Website hanya menampilkan tombol "Masuk Admin" yang membuka panel.

- Plus: nol perubahan kode panel/API; tanpa CORS (navigasi penuh, bukan fetch browser).
- Min: dua origin harus dikelola (DNS + sertifikat); rasa "dua aplikasi"; perpindahan login tetap
  terjadi di panel sehingga masalah sesi panel harus dibereskan di panel juga.

### Pola 2 — Login di website (SSO ringan, lintas origin)
Halaman website memanggil `POST https://api.asik.id/auth/login`, lalu memindahkan sesi ke panel.

- Plus: login terasa berada di website.
- Min: **wajib** `CORS_ORIGINS` memuat origin website; token harus pindah lewat cookie domain induk
  atau respons API — menaruh token di URL tidak diterima (history, `Referer`, log proxy).
- Risiko: permukaan autentikasi admin berpindah ke properti publik yang biasanya lebih sering berubah
  dan punya lebih banyak pihak (editor konten, plugin, analytics).

### Pola 3 — Satu origin lewat reverse proxy  ⭐ direkomendasikan
Satu domain: `/` website publik, `/admin` panel Next.js (`basePath: "/admin"`), `/api` NestJS
(`app.setGlobalPrefix("api")`).

- Plus: tanpa CORS sama sekali; sesi bisa jadi **cookie** `HttpOnly; Secure; SameSite=Lax`
  (token tidak terbaca JavaScript → sekaligus membereskan localStorage + auto-refresh);
  satu sertifikat, satu firewall, satu URL yang dilaporkan ke user.
- Min: perlu nginx/Caddy di VPS; **semua URL luar ikut berubah** — `api.asik.id/device/*` di
  `spj-frontend` (`src/services/syncService.js`) dan URL webhook Midtrans/Xendit harus diperbarui;
  `basePath` Next mengubah hardcoded `href="/dashboard"` dsb. di `apps/admin`.

## Konsekuensi (berlaku di semua pola)

| Kebutuhan | Catatan |
|---|---|
| Gerbang self-register | `POST /auth/register` + tab "Daftar" harus mati sebelum halaman publik online. |
| Sesi | Access token 15 menit (`JWT_EXPIRES`) tanpa pemanggilan `/auth/refresh` dari panel. |
| Rate limit | `@nestjs/throttler` masih in-memory: hilang saat restart & tidak akurat multi-instance. `REDIS_URL` ada di `.env` tapi belum dipakai kode. |
| MFA | API siap (`mfaEnabled`, `mfaSecret`, TOTP), UI belum ada. Panel yang terjangkau internet sebaiknya mewajibkan MFA untuk `SUPER_ADMIN`. |
| HTTPS | `Secure` cookie + `helmet`/CSP; tanpa HTTPS, cookie/httpOnly tidak bermakna. |
| Target database | API dan seed harus satu DB (`DB_LOCAL` / `DATABASE_URL`), lihat `docs/ops.md`. |
| Env | `NEXT_PUBLIC_API_URL` di- bake saat build; Pola 3 mengganti ini dengan path relatif. |

## Yang berubah kalau ambil Pola 3

- Perbaikan sesi cukup: `credentials: "include"` + `GET /auth/me` + refresh di `middleware.ts`.
  Bantuan `apiFetch` per-file tetap berguna untuk seragamkan penanganan error, tapi tidak lagi
  wajib menyimpan/merotasi token di client.
- Perlu endpoint baru: `POST /auth/logout` (sudah ada) harus menghapus cookie, dan perlu
  `GET /auth/me` (belum ada).
- Perlu keputusan cookie name + domain + max-age; `REFRESH_EXPIRES=7d` jadi patokan umur sesi.

## Pertanyaan terbuka (butuh jawaban owner)

1. Website publiknya proyek apa — `spj-frontend` (Vite, ada `LandingPage.jsx`) atau situs baru?
2. Domain: satu domain dengan path (`asik.id/admin`) atau subdomain (`admin.asik.id`)?
3. Form login admin berada di website, atau cukup tombol masuk ke panel?
4. Hosting panel/API: VPS sendiri (bisa pasang nginx/Caddy → Pola 3) atau hosting static
   (Vercel/Netlify → Pola 1/2 + CORS)?

## Rekomendasi sementara

Pola 3 + form login tetap di panel + sesi cookie. Kalau hosting belum bisa pasang reverse proxy,
mulai dari Pola 1 (link ke panel di subdomain sendiri) dan naik ke Pola 3 saat deploy; jangan
mulai dari Pola 2 karena memindahkan autentikasi admin ke halaman publik tanpa manfaat fungsional.
