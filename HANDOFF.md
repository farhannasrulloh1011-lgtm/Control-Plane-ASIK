# Handoff — ASIK Control Plane + spj-frontend

**Tanggal:** 2026-11-02
**Status:** Phase 1 (MVP) selesai, Phase 2 (invoice/webhook/reminder) selesai.
**Sumber detail:** `PROGRESS.md`, `docs/api.md`, `docs/admin-panel.md`.

---

## 1. Runtime saat handoff

| Service | URL | Catatan |
|---|---|---|
| Postgres embedded | `127.0.0.1:5432` | `npm run db:dev`, data di `.pgdata` |
| API | http://localhost:4000 | `npm run dev` (nest watch) |
| Admin panel | http://localhost:3000 | Next dev, login `admin@asik.id` |
| Aplikasi SPJ | http://localhost:5173 | repo `../administrasi-spj-bos/spj-frontend` |

Jalankan: `npm run db:dev` (terminal 1) lalu `npm run dev` (terminal 2) dari root
Control Plane ASIK.

---

## 2. Yang sudah selesai

### Auth & keamanan
- Validasi env fail-fast: 3 JWT secret wajib, ≥32 karakter, berbeda.
- MFA: `mfaToken` 5 menit hanya setelah password benar; field `email` dihapus.
- Access vs refresh token terpisah (`typ`), tabel `RefreshSession`, rotasi + revoke
  semua sesi saat reuse, `POST /auth/logout`.
- Rate limit: login/MFA 5/menit, refresh/logout 30/menit, global 120/menit.
- CORS allowlist via `CORS_ORIGINS`; request tanpa `Origin` tetap dilayani.
- Kredensial default dihapus dari seed, login page, script, docs.

### Device & sinkronisasi
- `/device/activate`, `/device/heartbeat`, `/device/events`.
- `/device/sync/push|pull|status`: whitelist metadata-only (tanpa BKU/LPJ/keuangan),
  scrub field sensitif, limit 64 KB, kedalaman 6, array 500.
- Key canonical **snake_case** sesuai klien `spj-frontend`; input camelCase dinormalkan.
- Pull memfilter ulang payload lama.

### Admin & audit
- CRUD School, License (suspend/reactivate/extend), admin `/devices`.
- `GET /audit` (SUPER_ADMIN): filter entity/entityId/adminId/action/search/from/to,
  limit max 500, tanggal `YYYY-MM-DD` inklusif.

### Phase 2 — invoice & pembayaran
- `GET /invoices`, `GET /invoices/:id`, `POST /invoices` (status `SENT`, nomor
  `INV-YYYYMM-XXXXXX`), `POST /invoices/:id/cancel`.
- Webhook `POST /webhooks/payment/midtrans` (SHA512 signature) dan `/xendit`
  (`x-callback-token`, timing-safe).
- Lunas: invoice `PAID`, lisensi `ACTIVE` + `endDate` +1 tahun (Rencana C, 2026-11-30), audit `PAYMENT`
  (`adminId = null`), klaim atomik → webhook ganda idempoten.
- Semua payload disimpan di `PaymentWebhook`; nominal beda ditolak.
- Job 00:00 WIB: expired → GRACE → READ_ONLY, invoice `SENT` lewat tempo → `OVERDUE`.
- Job 00:05 WIB: reminder H-7/H-3/H-1 (dedupe `ReminderLog`), email via SMTP opsional
  (tanpa SMTP hanya log).

### Panel admin
- Halaman: `/dashboard`, `/schools`, `/licenses`, `/invoices`, `/invoices/new`, `/audit`.
- Badge status sekolah/lisensi/invoice; kontras link diperbaiki (sebelumnya
  `text-cyan-300` di atas putih).

### spj-frontend (repo tetangga)
- Form `/daftar` menambah `Username`, `Password`, `Konfirmasi Password`
  (password tidak dikirim ke Control Plane, tidak disimpan di draf).
- `src/utils/localAccount.js`: akun lokal, password disimpan sebagai hash
  (`sha256:`, fallback `fnv:`), login memverifikasi akun lokal.
- `src/components/LicenseCardModal.jsx`: popup "Selamat, registrasi Anda berhasil!"
  dengan kartu berisi sekolah, NPSN, kode lisensi, status, masa berlaku,
  **username & password**; tombol Cetak Kartu dan Download PNG.
- Instalasi lama tanpa akun lokal tetap bisa login (perilaku lama).

---

## 3. Hasil pengujian

| Area | Hasil |
|---|---|
| Alur token auth | 12/12 PASS |
| MFA | 7/7 PASS |
| Sync + CORS | 10/10 PASS |
| Audit | 15/15 PASS |
| Invoice + webhook + reminder | 21/21 PASS |
| Integrasi sync dengan `SYNC_KEYS` SPJ | 5/5 PASS |
| Build API / `tsc` admin / build SPJ | 0 error |

Data uji sudah dibersihkan (0 sekolah/device/invoice/webhook/reminder sisa uji).

---

## 4. Yang belum selesai

1. **Phase 3:** dashboard progres LPJ per sekolah, alert lisensi hampir habis /
   device offline.
2. Opsional: halaman detail invoice, kirim email invoice manual, ekspor laporan.
3. Reset password lokal SPJ belum ada (password hanya terlihat saat popup registrasi).

---

## 5. Konfigurasi yang perlu diisi

| Env | Dampak bila kosong |
|---|---|
| `MIDTRANS_SERVER_KEY` | Webhook Midtrans balas 503 |
| `XENDIT_CALLBACK_TOKEN` | Webhook Xendit balas 503 |
| `SMTP_*` | Email tidak dikirim, hanya dicatat log |

Env lain yang relevan: `CORS_ORIGINS`, `REGISTER_TRIAL_DAYS`, `SEED_ADMIN_PASSWORD`.
Lihat `.env.example`.

---

## 6. Jebakan / catatan teknis

- `npx tsc --noEmit` di root gagal karena TypeScript v7 menolak `baseUrl`;
  gunakan build workspace (`nest build`, `tsc` di `apps/admin`).
- Repo Control Plane belum berupa git repository; `spj-frontend` punya perubahan
  belum di-commit (`D src/components/layout/LicenseBanner.jsx`) yang bukan dari sesi ini.
- `npm run dev` root memakai `&`/`wait` (bash-only) dan butuh `npm run db:dev` terpisah.
- Migrasi terakhir: `20261102090000_phase2_invoices` (AuditLog.adminId nullable,
  tabel `ReminderLog`).
