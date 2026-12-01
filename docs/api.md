# API Reference

Kontrak lengkap masih merujuk ke `BLUEPRINT.md` section 6 (spec OpenAPI menyusul). Ini ringkasan endpoint yang aktif saat ini:

## Registrasi publik (dipanggil dari aplikasi SPJ)

`POST /public/register` — tanpa autentikasi, rate limit 5/menit/IP.

Request:
```json
{
  "schoolName": "SDN Uji Integrasi",   // wajib
  "npsn": "12345678",                   // wajib, tepat 8 digit
  "operatorName": "Andi Operator",      // wajib
  "email": "operator@sekolah.sch.id",   // wajib, format email
  "phone": "08xx",                      // opsional
  "address": "Jl. ..."                  // opsional
}
```

Respons (201):
```json
{
  "schoolId": "<uuid>",
  "licenseCode": "ASIK-XXXX-XXXX-XXXX",
  "status": "TRIAL",
  "trialDays": 14,
  "endDate": "2026-11-15T07:11:16.972Z"
}
```

Error:
- `409 NPSN_ALREADY_EXISTS` — sekolah sudah terdaftar (idempoten; jangan buat duplikat)
- `400` — validasi field gagal
- `429` — melewati batas rate limit

Setelah sukses, aplikasi SPJ langsung lanjut `POST /device/activate` dengan header
`x-license-code` + `x-app-version` dan body `{"fingerprint": "...", "appVersion": "..."}`.
Masa trial default 14 hari (diatur `REGISTER_TRIAL_DAYS` di `.env`).

## Sinkronisasi konfigurasi (`/device/sync`)

Autentikasi device: header `X-License-Code`, `X-Device-Fingerprint`, `X-App-Version`.
Lisensi `SUSPENDED`/`EXPIRED` → 403; device tidak aktif → 404.

`POST /device/sync/push` body `{ snapshot, checksum?, appVersion? }`. Server hanya
menyimpan key whitelist. Nama camelCase maupun snake_case diterima, tetapi selalu
disimpan dan dikembalikan dalam **snake_case** (kontrak klien `spj-frontend`):
`data_sekolah`, `profil_sekolah`, `pejabat_sekolah`, `data_guru`, `data_tendik`,
`auth_user` (hanya `name` + `role`), `pengaturan_aplikasi`, `notes`, `spj_nomor_surat`.

- Key di luar whitelist dibuang dan dilaporkan di `rejectedKeys`; snapshot kosong → 400.
- Field bernama password/token/secret/API key/credential di level mana pun dibuang.
- Snapshot > 64 KB → 413 `SNAPSHOT_TOO_LARGE`.
- `auth_user` dipersempit ke `name` + `role`. Isi LPJ/BKU, nominal, dan dokumen hasil
  generate tidak boleh dikirim dan tidak akan tersimpan.

`GET /device/sync/pull` mengembalikan `updates` dari push device lain di lisensi yang sama
sejak pull terakhir (difilter ulang saat dibaca), plus `updatesMeta` dan status lisensi.
`GET /device/sync/status` mengembalikan status koneksi + waktu push/pull terakhir.

## Audit log (admin)

`GET /audit` — hanya `SUPER_ADMIN` (role lain 403). Hanya membaca.

Query (semua opsional):
`entity`, `entityId`, `adminId`, `action`, `search`, `from`, `to`, `limit`.

- `entity`/`action` case-insensitive (`entity=school` cocok dengan `School`).
- `search` mencocokkan action, entity, entityId, serta email/nama admin.
- `from`/`to` menerima ISO date-time atau `YYYY-MM-DD`. Tanggal saja: `from` = awal hari,
  `to` = akhir hari (zona waktu server). Tanggal invalid → 400 `INVALID_FROM`/`INVALID_TO`;
  `from` > `to` → 400 `INVALID_DATE_RANGE`.
- `limit` default 100, maksimum 500. Urut `createdAt` terbaru dulu.
- Respons: array `{ id, adminId, action, entity, entityId, ip, createdAt,
  admin: { id, email, name, role } }`.

## Invoice (admin)

Guard JWT. `GET /invoices`, `GET /invoices/:id` terbuka untuk semua admin; mutasi
khusus `SUPER_ADMIN` dan `FINANCE`.

- `GET /invoices?status=&schoolId=&search=&page=&limit=` — `status` case-insensitive,
  `search` mencocokkan nomor invoice, `paymentRef`, dan kode lisensi. Respons
  `{ total, page, limit, items }`; tiap item menyertakan `license { id, code, status, school }`.
- `POST /invoices` body `{ licenseId, amount, dueDate }`. Nomor dibuat otomatis
  `INV-YYYYMM-XXXXXX`, status awal `SENT`, tulis `AuditLog` aksi `CREATE`.
- `POST /invoices/:id/cancel` → `CANCELLED`. Invoice `PAID` → 400 `INVOICE_ALREADY_PAID`;
  sudah `CANCELLED` → 400 `INVOICE_ALREADY_CANCELLED`.

Job harian menandai invoice `SENT` yang lewat `dueDate` menjadi `OVERDUE`.

## Webhook pembayaran (publik)

`POST /webhooks/payment/midtrans` dan `POST /webhooks/payment/xendit`. Tanpa JWT,
tetap terkena rate limit global.

- Midtrans: verifikasi `signature_key = SHA512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)`.
  `settlement` (atau `capture` + `fraud_status=accept`) dianggap lunas. Nomor invoice = `order_id`.
- Xendit: header `x-callback-token` harus sama dengan `XENDIT_CALLBACK_TOKEN`
  (perbandingan timing-safe). Nomor invoice = `external_id`; status `PAID`/`SETTLED`.
- Key provider kosong → 503 `WEBHOOK_NOT_CONFIGURED`; signature salah → 401
  `INVALID_SIGNATURE`; invoice tidak ada → 404; nominal beda → 400 `AMOUNT_MISMATCH`;
  invoice `CANCELLED` → 400 `INVOICE_CANCELLED`.
- Saat lunas (atomik dalam satu transaksi): invoice → `PAID` + `paidAt` + `paymentRef`,
  lisensi → `ACTIVE` dan `endDate` +1 tahun (dari `endDate` bila masih berlaku, jika tidak
  dari sekarang; kebijakan Rencana C, lihat `license-policy.ts`), `AuditLog` aksi `PAYMENT`
  dengan `adminId = null` (aktor sistem).
- Webhook berulang idempoten: respons `{ duplicate: true }`, lisensi tidak diperpanjang dua kali.
- Setiap panggilan disimpan di `PaymentWebhook` (`rawBody`, `signature`, status
  `processed`/`failed`) untuk audit dan replay.

## Email

`SMTP_HOST` kosong → email tidak dikirim, hanya dicatat di log (`MailService`). Bila diisi
(`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`):

- Setelah pembayaran lunas → email konfirmasi ke `school.contactEmail`.
- Job harian 00:05 WIB → reminder H-7, H-3, H-1 sebelum `endDate` (satu kali per hari per
  lisensi, dicatat di `ReminderLog`).

## CORS

Hanya origin di `CORS_ORIGINS` (dipisah koma, default `http://localhost:3000,http://localhost:5173`)
yang mendapat header CORS. Request tanpa header `Origin` (curl, device lokal, server-to-server)
tetap dilayani. Aplikasi LPJ berbasis `file://` mengirim `Origin: null`; tambahkan `null`
ke `CORS_ORIGINS` hanya jika distribusinya memang begitu.

