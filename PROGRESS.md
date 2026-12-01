# Progres — ASIK Control Plane

**Terakhir diperbarui:** 2026-12-01
**Status:** Phase 1 selesai, Phase 2 (invoice/webhook/reminder) selesai. Berikutnya Phase 3.

Dokumen ini catatan kerja. Kontrak produk tetap di `PRD.md`, arsitektur di `BLUEPRINT.md`.

---

## 1. Ringkasan kondisi

| Area | Status |
|---|---|
| Auth admin (login, MFA, refresh rotation, RBAC) | Selesai + diuji |
| Rate limit | Selesai (login/MFA 5/menit, refresh/logout 30/menit, global 120/menit) |
| Validasi environment | Selesai (fail-fast, 3 secret wajib berbeda) |
| CORS allowlist | Selesai |
| Sync konfigurasi (`/device/sync/*`) | Selesai + whitelist ketat |
| Registrasi publik + trial | Selesai |
| CRUD School & License | Selesai |
| Device activate/heartbeat/events | Selesai |
| Cron expiry | Selesai (+ overdue invoice + reminder H-7/H-3/H-1) |
| Panel admin (login, dashboard, schools, licenses, invoices, audit) | Jalan, kontras teks diperbaiki |
| Invoice manual | Selesai |
| Webhook pembayaran (Midtrans/Xendit) + extend otomatis | Selesai |
| Reminder email | Selesai (opsional via SMTP; tanpa SMTP hanya log) |
| Audit log | Selesai (`GET /audit`, filter, guard SUPER_ADMIN) |
| Admin devices (`/devices`) | Selesai (list + deactivate, sudah terdaftar di module) |

---

## 2. Yang selesai di sesi terakhir

### 2.1 Hardening autentikasi

- `apps/api/src/config/env.ts`: validasi seluruh env sebelum Nest start. `JWT_SECRET`,
  `JWT_REFRESH_SECRET`, `JWT_LICENSE_SECRET` wajib ada, minimal 32 karakter, bukan nilai
  contoh, dan saling berbeda. Semua fallback `|| "change-me"` dihapus dari
  `jwt.strategy.ts`, `auth.module.ts`, `devices.module.ts`.
- MFA: `mfaToken` berumur 5 menit hanya terbit setelah password benar.
  `MfaVerifyDto` hanya menerima `{ mfaToken, code }`; field `email` dihapus.
- Access vs refresh token terpisah (`typ` claim, secret berbeda). Tabel `RefreshSession`
  + migrasi `20261031120000_add_refresh_session`. Refresh merotasi token; reuse token lama
  mencabut seluruh sesi admin. Ada `POST /auth/logout`.
- `JwtStrategy` menolak token yang bukan `typ: "access"`.
- `@nestjs/throttler` dipasang: login/MFA 5/menit, refresh/logout 30/menit, global 120/menit.
- Kredensial default dihapus dari login page, `prisma/seed.js`, `prisma/seed.ts`,
  `scripts/simulate.mjs`, `.env.example`, `README.md`, `docs/admin-panel.md`,
  `docs/simulation.md`.
- Password admin sekarang dari `SEED_ADMIN_PASSWORD` di `.env`; seed bisa reset password.
  Ketiga JWT secret sudah diganti acak.

### 2.2 CORS allowlist

- `CORS_ORIGINS` baru di `env.ts` (default `http://localhost:3000,http://localhost:5173`).
- `apps/api/src/main.ts`: `enableCors` hanya mengizinkan origin di allowlist, header device
  eksplisit (`X-License-Code`, `X-Device-Fingerprint`, `X-App-Version`).
- Request tanpa header `Origin` (curl, device lokal, server-to-server) tetap dilayani.

### 2.3 Sync konfigurasi metadata-only

`apps/api/src/modules/sync/sync.service.ts`:

- Whitelist sesuai `PROMPT_SINKRONISASI_SPJ.md`: `dataSekolah`, `profilSekolah`,
  `pejabatSekolah`, `daftarGuru`, `daftarTendik`, `auth_user`, `pengaturanAplikasi`,
  `notes`, `spj_nomor_surat`.
- Nama camelCase dipetakan ke snake_case (`dataSekolah` → `data_sekolah`, dst) karena
  klien `spj-frontend` memakai snake_case; key selalu disimpan/dikembalikan snake_case.
- Key di luar whitelist dibuang, dilaporkan di `rejectedKeys`; snapshot kosong → 400
  `SNAPSHOT_EMPTY`; hanya key terlarang → 400 `SNAPSHOT_KEYS_REJECTED`.
- Scrub rekursif field `password/token/secret/api key/credential/pin`; `auth_user` hanya
  `name` + `role`.
- Batas 64 KB → 413 `SNAPSHOT_TOO_LARGE`, kedalaman 6, array maks 500 item.
- Pull memfilter ulang payload lama sebelum dikirim (baris pra-whitelist tidak bocor).
- IP device dicatat di push.
- DTO: `checksum` maks 128 char, `appVersion` maks 32 char.

`apps/api/src/modules/devices/devices.service.ts`: header kosong tidak lagi 500 Prisma,
kini 401 `LICENSE_CODE_REQUIRED` / `DEVICE_FINGERPRINT_REQUIRED`.

### 2.4 Perbaikan `npm run dev`

- Root `package.json`: `dev` dijalankan paralel
  (`npm run dev -w apps/api & npm run dev -w apps/admin & wait`). Bash-only.
- `apps/api/package.json`: tambah alias `"dev": "nest start --watch"`.
- `env.ts` memuat `.env` dengan menelusuri dari `cwd`/`INIT_CWD` ke atas, jadi tetap
  terbaca walau `nest start` berjalan dari `apps/api`.

### 2.5 Dokumentasi

- `docs/api.md`: section `/device/sync` + CORS.
- `.env.example`: hapus baris `[TEMPLATE]` nyasar, tambah `CORS_ORIGINS`.

### 2.6 Modul audit (2026-11-02)

`apps/api/src/modules/audit/` (`audit.module.ts`, `audit.controller.ts`, `audit.service.ts`),
didaftarkan di `AppModule`.

- `GET /audit` — guard `JwtAuthGuard` + `RolesGuard`, hanya `SUPER_ADMIN` (role lain 403).
- Filter: `entity`, `entityId`, `adminId`, `action`, `search`, `from`, `to`, `limit`.
  Pencocokan entity/action case-insensitive; `search` mencakup action, entity, entityId,
  email/nama admin.
- Tanggal `YYYY-MM-DD`: `from` = awal hari, `to` = akhir hari (zona server). Tanggal
  invalid → 400 `INVALID_FROM`/`INVALID_TO`; rentang terbalik → 400 `INVALID_DATE_RANGE`.
- `limit` default 100, maks 500; urut `createdAt` desc; respons array + relasi
  `admin { id, email, name, role }` (sesuai halaman audit admin).
- Koreksi status: `GET /devices` + `POST /devices/:id/deactivate` ternyata sudah ada
  (`admin-devices.controller.ts`) — sebelumnya tercatat 404, tidak benar.

### 2.7 Perbaikan kontras panel (2026-11-02)

Penyebab "putih di atas putih": link memakai `text-cyan-300` dan tombol `text-green-400`
di atas panel putih (`bg-surface`). Diganti token desain:

- Semua link sekolah/lisensi → `text-primary hover:underline`.
- Tombol Reaktivasi → `text-success`; tombol Suspend/Reaktivasi di halaman detail →
  `bg-danger` / `bg-success` + `text-white`.
- Komponen baru `apps/admin/src/components/StatusBadge.tsx`: badge warna status
  (`ACTIVE` hijau, `TRIAL` biru, `GRACE`/`READ_ONLY` kuning, `SUSPENDED` merah,
  `EXPIRED` abu) dipakai di daftar & detail sekolah/lisensi.
- Halaman audit: error dibersihkan tiap reload, tampil jumlah baris.

Verifikasi: `tsc --noEmit` admin 0 error, semua route (`/dashboard`, `/schools`,
`/licenses`, `/audit`, `/schools/new`, `/licenses/new`) 200 dan ter-compile Next.

### 2.8 Phase 2 — invoice, webhook, reminder (2026-11-02)

Migrasi `20261102090000_phase2_invoices`:

- `AuditLog.adminId` jadi opsional (`ON DELETE SET NULL`) agar webhook/job bisa menulis
  audit dengan aktor sistem (`adminId = null`).
- Tabel `ReminderLog` (`licenseId`, `kind`, `sentOn`, unik per lisensi+jenis+hari).

Modul invoice `apps/api/src/modules/invoices/`:

- `GET /invoices` (filter status/schoolId/search, paginasi, relasi lisensi+sekolah),
  `GET /invoices/:id`, `POST /invoices` (status awal `SENT`, nomor `INV-YYYYMM-XXXXXX`,
  audit `CREATE`), `POST /invoices/:id/cancel` (audit `CANCEL`).
- Mutasi hanya `SUPER_ADMIN`/`FINANCE`; baca untuk semua admin.

Modul webhook `apps/api/src/modules/webhooks/`:

- `POST /webhooks/payment/midtrans` — verifikasi SHA512 signature, terima
  `settlement` / `capture`+`accept`.
- `POST /webhooks/payment/xendit` — header `x-callback-token` dibandingkan timing-safe.
- Lunas: invoice `PAID`, lisensi `ACTIVE` + `endDate` 1 bulan, audit `PAYMENT`
  (`adminId = null`), semua dalam satu transaksi dengan klaim atomik
  *(catatan 2026-11-30: diselaraskan ke `+1 tahun` oleh Rencana C, lihat section revisi & ADR).*
  (`updateMany` status) sehingga webhook ganda idempoten.
- Nominal tidak cocok → 400 `AMOUNT_MISMATCH`; key provider kosong → 503;
  signature salah → 401. Semua panggilan disimpan di `PaymentWebhook`.

Email + job `apps/api/src/mail/` dan `jobs/expiry.job.ts`:

- `MailService` pakai `nodemailer`; tanpa `SMTP_HOST` hanya mencatat log.
- Job 00:05 WIB kirim reminder H-7/H-3/H-1, dedupe lewat `ReminderLog`.
- Job 00:00 WIB kini juga menandai invoice `SENT` lewat jatuh tempo → `OVERDUE`.

Panel admin: halaman `/invoices` (filter status, batalkan) dan `/invoices/new`
(pilih lisensi, nominal, jatuh tempo), nav "Invoice", badge status invoice,
audit menampilkan `system` untuk aksi non-admin.

Dependency baru: `nodemailer` (+`@types/nodemailer`) di `apps/api`.
Env baru: `MIDTRANS_SERVER_KEY`, `XENDIT_CALLBACK_TOKEN`, `SMTP_HOST`, `SMTP_PORT`,
`SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (semua opsional; dokumentasi di
`.env.example` dan `docs/api.md`).

### 2.9 Registrasi SPJ dengan akun lokal + kartu lisensi (2026-11-02)

Perubahan di repo `spj-frontend` (bukan API):

- Form `/daftar` menambah `Username`, `Password`, `Konfirmasi Password`.
  Validasi: username 3–32 (huruf/angka/`.`/`_`/`-`), password min. 8 dan memuat huruf+angka,
  konfirmasi harus sama. Password tidak disimpan di draf `registration_pending` dan tidak
  pernah dikirim ke Control Plane.
- `src/utils/localAccount.js` — akun lokal: password disimpan sebagai hash
  (`sha256:`; fallback `fnv:` bila Web Crypto tidak tersedia di konteks non-HTTPS).
  `saveLocalAccount()` juga mengisi `auth_user` untuk halaman dashboard.
- `src/components/LicenseCardModal.jsx` — popup setelah registrasi berhasil:
  "Selamat, registrasi Anda berhasil!" + kartu berisi sekolah, NPSN, kode lisensi,
  status, masa berlaku, **username & password**. Tombol **Cetak Kartu** (iframe print)
  dan **Download PNG** (canvas), plus Buka Dashboard.
- `LoginPage` memverifikasi username/password terhadap akun lokal. Instalasi lama tanpa
  akun lokal tetap memakai perilaku lama (username/password apa pun) agar tidak terkunci.

Verifikasi: `npm run build` di `spj-frontend` sukses, route `/daftar` 200.
Catatan: password hanya bisa dilihat saat popup; tidak ada alur reset password lokal.

### 2.10 Akses login: satu target database (2026-12-01)

Penyebab utama `401 INVALID_CREDENTIALS` di panel: **API dan seed tidak selalu menunjuk database
yang sama**. `.env` mengarah ke Supabase (pooler AWS ap-northeast-1), sedangkan `npm run db:dev`
mengunci `DATABASE_URL`/`DIRECT_URL` ke postgres embedded `localhost:5432/asik` (data `.pgdata`) saat
migrate + seed. Akun hasil seed tidak terlihat oleh API (dan sebaliknya).

- `scripts/local-db.mjs` — satu sumber kebenaran URL postgres embedded (`LOCAL_DATABASE_URL`, `isLocalDbMode()`).
- `apps/api/src/config/env.ts` — `DB_LOCAL=1|true` menimpa `DATABASE_URL` + `DIRECT_URL` ke DB embedded
  sebelum validasi schema, plus log target (kredensial disamarkan).
- `scripts/dev-db.mjs` — memakai konstanta yang sama (tidak lagi menduplikasi user/password/port inline).
- `scripts/doctor-admin.mjs` (baru) — diagnostik login: mode & target DB (URL disamarkan), daftar baris
  `Admin` (email, role, `active`, `mfaEnabled`), kecocokan `SEED_ADMIN_PASSWORD` dengan hash argon2
  tanpa mencetak password. Flag `--set-password` menyetel ulang hash + `active=true` + cabut
  `RefreshSession` akun itu. Read-only tanpa flag tersebut.
- Root `package.json` — script `dev:local`, `doctor`, `doctor:local`, `admin:reset-password`.
- `.env.example` — dokumentasi `DB_LOCAL`; `docs/ops.md` — runbook mode database + reset password.

Verifikasi: `nest build` 0 error; `DB_LOCAL=1 node scripts/doctor-admin.mjs` menampilkan
`mode -> DB_LOCAL` dan target `postgresql://asik:***@localhost:5432/asik` (konek gagal selama
`npm run db:dev` belum jalan — sesuai harapan). Uji end-to-end login masih menunggu keputusan
mode mana yang jadi default dev/prod (lihat section 5).

### 2.11 Gerbang registrasi + `/auth/me` + modul `/admins` (2026-12-01)

Konteks: panel akan dibuka sebagai bagian dari website publik (`docs/adr-akses-admin-website.md`),
maka pintu masuk akun admin tidak boleh lagi terbuka untuk siapa pun.

- `env.ADMIN_SELF_REGISTER` (default **false**) → `AuthService.register` balas `403 SELF_REGISTER_DISABLED`.
- `apps/admin/src/app/(auth)/login/page.tsx`: tab "Daftar" disembunyikan kecuali
  `NEXT_PUBLIC_ALLOW_REGISTER=true` (contoh di `apps/admin/.env.example`; Next tidak membaca `.env` root).
- `GET /auth/me` (Bearer) → `{ id, email, name, role, active, mfaEnabled, createdAt }` untuk probe sesi.
- Modul baru `apps/api/src/modules/admins/` (`admins.module|controller|service` + 3 DTO + `dto/roles.ts`),
  terdaftar di `AppModule`, seluruh endpoint (termasuk baca) `@Roles("SUPER_ADMIN")`:
  list/search/page, create (default SUPPORT, password min. 12 + huruf & angka, hash argon2),
  `PUT :id/role`, `POST :id/activate|deactivate`, `POST :id/reset-password`.
  Penjaga: `LAST_SUPER_ADMIN` (jangan sampai tidak ada SUPER_ADMIN aktif), `CANNOT_DEACTIVATE_SELF`,
  `EMAIL_ALREADY_REGISTERED`. Deaktivasi/reset password mencabut `RefreshSession` target.
  Semua mutasi → `AuditLog entity=Admin` tanpa password plaintext.
- `apps/api/package.json`: `test:admins`, `test:unit`, `test` (root `npm test` jadi menjalankan keduanya).
- Docs: `docs/api.md` (section `/auth` + `/admins`, contoh kode lisensi mengikuti format Rencana C),
  `docs/admin-panel.md` (gerbang register, `/auth/me`, `/admins`).

Catatan operasional: setelah self-register dimatikan, pembuatan akun admin **hanya** lewat
`POST /admins` (UI-nya belum ada) atau seed — sengaja, agar tidak ada jalur pendaftaran publik.

Target database dipilih: **Supabase** (bukan postgres embedded). `scripts/doctor-admin.mjs`
ditambah pemetaan pesan error → saran (tenant/user not found = pooler belum aktif/ref salah,
P2028 = butuh `?pgbouncer=true`, dll) dan peringatan otomatis bila host pooler dipakai tanpa flag.
Runbook lengkap: `docs/ops.md` section "Supabase sebagai database produksi".

Hasil cek 2026-12-01 terhadap `.env`: `DATABASE_URL` sudah memakai `?pgbouncer=true`, tetapi server
membalas `FATAL: (ENOTFOUND) tenant/user postgres.<ref> not found` pada port 6543 **dan** 5432.
Karena dua port pooler gagal dengan pesan sama, dugaan terkuat: connection pooling belum diaktifkan
di proyek itu, proyek di-pause, atau ref bukan milik proyek ini. Ini bukan cacat kode Control Plane —
migrate/seed tidak bisa jalan sebelum koneksi lulus (`npm run db:check`).

Alat baru untuk "Supabase dari nol":
- `scripts/db-hints.mjs` — satu sumber peta error→saran + `redact()` (dipakai doctor & bootstrap).
- `scripts/bootstrap-db.mjs` — cek koneksi → daftar tabel → `migrate deploy` → `db seed` → verifikasi
  jumlah `Admin`/`School`/`License`. Flag `--check` (baca saja) dan `--skip-seed`; tanpa flag hapus data.
- Script root: `db:check`, `db:check:local`, `db:bootstrap`, `db:bootstrap:local`.

---

## 3. Hasil pengujian

Uji HTTP terhadap build baru + Postgres nyata:

| Uji | Hasil |
|---|---|
| Login password benar → access + refresh | 201, 12/12 cek alur token PASS |
| Access token dipakai sebagai refresh | 401 |
| Refresh rotasi, token lama dipakai ulang | 201 lalu 401, semua sesi dicabut |
| Refresh setelah logout | 401 |
| `/schools` tanpa token / token sampah | 401 / 401 |
| 8 login beruntun | `401 401 401 401 401 429 429 429` |
| MFA (tanpa password, kode benar, mfaToken sebagai Bearer) | 7/7 PASS |
| CORS origin admin / asing / tanpa Origin | ACAO ada / tanpa ACAO / 200 |
| Sync whitelist + key asing + nested password | 201, key asing dilaporkan, field sensitif hilang |
| Snapshot kosong / hanya key terlarang / 70 KB | 400 / 400 / 413 |
| Pull device lain | update terfilter |
| Lisensi SUSPENDED saat push | 403 |
| `nest build` API | 0 error |

Data uji dihapus setelah pengujian.

**Total uji sync + CORS: 10/10 PASS.**

Uji modul audit (2026-11-02):

| Uji | Hasil |
|---|---|
| `/audit` tanpa token | 401 |
| Respons array + relasi admin | 200, 25 baris |
| Filter `entity` / `action` case-insensitive | sesuai |
| Filter `entityId` / `adminId` | sesuai |
| Filter `from`+`to` (tanggal hari ini) | 1 baris |
| `limit=1` | 1 baris |
| Tanggal invalid / rentang terbalik | 400 `INVALID_FROM` / 400 `INVALID_DATE_RANGE` |
| Role SUPPORT | 403 |
| `GET /devices` | 200 |

**Total uji audit: 15/15 PASS.**

Uji Phase 2 invoice + webhook (2026-11-02, API `:4100` + key uji):

| Uji | Hasil |
|---|---|
| Buat invoice → `SENT`, nomor `INV-YYYYMM-XXXXXX` | 201 |
| Validasi body invoice | 400 |
| List + relasi lisensi/sekolah, filter status | sesuai |
| Midtrans signature salah | 401 |
| Midtrans `settlement` → invoice `PAID` + `paymentRef` | 201 |
| Lisensi `ACTIVE`, `endDate` +30 hari | sesuai |
| Webhook duplikat | idempoten, `endDate` tidak berubah |
| Nominal beda | 400 `AMOUNT_MISMATCH` |
| Xendit token salah / `PAID` | 401 / 201 |
| Cancel invoice `PAID` / cancel ganda | 400 / 400 |
| SUPPORT lihat boleh, buat 403 | sesuai |
| Invoice tak dikenal | 404 |
| Raw webhook + audit sistem (`adminId=null`) | tersimpan |
| Reminder H-7 tercatat sekali, tidak dobel | 2/2 PASS |

**Total uji Phase 2: 21/21 PASS.**

Uji integrasi sync dengan `spj-frontend` (2026-11-02, `SYNC_KEYS` klien):

| Uji | Hasil |
|---|---|
| Push payload snake_case dari klien | 201, 5 key tersimpan |
| Pull mengembalikan key snake_case | sesuai |
| Filter whitelist klien tidak membuang update | 5/5 lolos |
| `auth_user` hanya `name` + `role` | sesuai |
| Input camelCase tetap diterima & dinormalkan | sesuai |
| Key terlarang (`bku`) dibuang | sesuai |

**Total uji integrasi sync: 5/5 PASS.**

Uji modul `/admins` (2026-12-01, `AdminsService` dengan Prisma tiruan, tanpa DB):

| Uji | Hasil |
|---|---|
| create menolak email duplikat | 400 `EMAIL_ALREADY_REGISTERED` |
| create menyimpan hash argon2, audit tanpa plaintext | PASS (2 uji: hash + default SUPPORT) |
| setRole menolak demosi SUPER_ADMIN terakhir | 400 `LAST_SUPER_ADMIN` |
| setRole boleh bila SUPER_ADMIN lain ada | PASS + audit `ROLE_CHANGE` |
| setActive menolak nonaktifkan diri sendiri | 400 `CANNOT_DEACTIVATE_SELF` |
| setActive(false) mencabut RefreshSession | PASS + audit `DEACTIVATE` |
| resetPassword ganti hash + `sessionsRevoked` | PASS |
| findAll batasi `limit` 200, `page` min 1 | PASS |

**Total uji `/admins`: 9/9 PASS** (`npm run test:unit` = policy 10/10 + admins 9/9).

---

## 4. Cara menjalankan

```bash
npm run db:dev        # terminal 1: Postgres embedded + migrate + seed
npm run dev           # terminal 2: API watch (:4000) + admin dev (:3000)
```

- Admin: http://localhost:3000 — login `admin@asik.id` + `SEED_ADMIN_PASSWORD`
  dari `.env`.
- API: http://localhost:4000
- Log dev: `/tmp/asik-dev.log`; log DB: `/tmp/asik-db.log`.
- Data DB di `.pgdata` (gitignored). Hapus folder untuk reset.
- Dokumentasi alur: `docs/simulation.md`, `docs/admin-panel.md`, `docs/api.md`.

---

## 5. Sisa pekerjaan (prioritas)

0. Login CP (dibuka 2026-12-01): **konfirmasi penyebab** — `npm run doctor` menghasilkan
   `FATAL: (ENOTFOUND) tenant/user postgres.<ref> not found`, artinya `DATABASE_URL`/`DIRECT_URL`
   di `.env` menunjuk project ref Supabase yang tidak dikenal (atau pooler/project mati).
   Perbaikannya: ganti connection string yang benar, atau pakai `DB_LOCAL=1 npm run dev:local`
   + `npm run db:dev`. Setelah DBreachable: `npm run admin:reset-password`.
   Konteks: admin akan diakses lewat website publik (lihat `docs/adr-akses-admin-website.md`, menunggu keputusan pola).
1. Phase 3: dashboard progres LPJ per sekolah, alert lisensi hampir habis / device offline.
2. Opsional: halaman detail invoice, kirim email invoice manual, dan laporan ekspor.

Catatan teknis:

- `npx tsc --noEmit` di root gagal karena TypeScript v7 (root devDependencies) menolak
  `baseUrl` di `apps/api/tsconfig.json`. `nest build` tetap sukses; workspace API memakai
  TypeScript 5.
- ~~Repo ini belum berupa git repository (`.git` tidak ada), jadi belum ada commit/riwayat.~~ **Dikoreksi 2026-11-30:** `.git` ada, branch `main`, sudah ada commit/riwayat.
- Client `spj-frontend` (`src/services/syncService.js`) memakai whitelist snake_case
  (`data_sekolah`, `data_guru`, `data_tendik`, `auth_user`, `notes`, `spj_nomor_surat`);
  API sudah disesuaikan agar pull mengembalikan nama key yang sama.


## Revisi kerangka kerja lisensi — Rencana C (2026-11-30)

- Sumber kebenaran disesuaikan: **repo1 `KEPUTUSAN-AKUN-LISENSI.md` §9** + `CONSTITUTION`.
- **Kode lisensi `ASIK-<NPSN>-xxxx-xxxx`.** `LicensesService.genCode(npsn)` + `uniqueCode(school.npsn)`, `genSegment` lowercase hex; `schema.prisma` komentar; `License.code @unique`. Lisensi lama `ASIK-XXXX-XXXX-XXXX` perlu keputusan migrasi. Kode lisensi terpisah dari barcode pembayaran.
- **Trial→ACTIVE, masa 1 tahun, QRIS/VA invoice.** CP `Midtrans` webhook + invoice; `endDate` +1 tahun + `ACTIVE` + manager CAS + popup `ACTIVE` belum ditutup. `PAID` webhook diselaraskan ke `+1 tahun` di kode (2026-11-30, `license-policy.ts`).
- **Implementasi CP 2026-11-30:** generator kode lisensi terpusat (`license-policy.ts`), `PublicRegisterService` ikut format Rencana C, webhook PAID `+1 tahun`, unit test policy 10/10 PASS. Lihat `docs/adr-rencana-c-license.md`.
