# BLUEPRINT — ASIK Control Plane

> Dokumen ini adalah panduan teknis untuk OpenCode / developer.
> Baca `PRD.md` dulu untuk konteks produk.

## 1. Prinsip Arsitektur

1. **Satu pintu pusat, dua arah akses.**
   - Admin akses panel via browser ke `admin.asik.id`.
   - Aplikasi lokal ASIK akses API via outbound HTTPS ke `api.asik.id`.
2. **Sekolah tidak perlu IP publik / port forwarding / VPN.**
3. **Aplikasi lokal tidak pernah diakses langsung oleh pusat.**
4. **Koneksi selalu inisiasi dari klien ke server.**
5. **Server tidak menyimpan isi LPJ atau data keuangan sekolah.**

## 2. Arsitektur High-Level

```
┌──────────────────────────────────────┐
│  Browser Admin (Founder, Finance,    │
│  Support, Auditor)                   │
└──────────────┬───────────────────────┘
               │ HTTPS
               ▼
┌──────────────────────────────────────┐
│  admin.asik.id  (Next.js / SPA)      │
│  - Login, MFA, RBAC                  │
│  - Panel lisensi, sekolah, invoice   │
└──────────────┬───────────────────────┘
               │ Internal (JWT)
               ▼
┌──────────────────────────────────────┐
│  api.asik.id  (API server)           │
│  - Auth, Lisensi, Heartbeat, Event   │
│  - Webhook payment gateway           │
│  - Cron: expiry, reminder, offline   │
└──────────────┬───────────────────────┘
               │
      ┌────────┴────────┐
      ▼                 ▼
┌───────────┐    ┌──────────────┐
│ PostgreSQL│    │ Redis (cache)│
└───────────┘    └──────────────┘
      ▲
      │ HTTPS (outbound)
      │
┌─────┴─────────────────────────────┐
│  Aplikasi ASIK (local di sekolah) │
│  - License agent (heartbeat)      │
│  - Web local (localhost:xxxx)     │
└───────────────────────────────────┘
```

## 3. Tech Stack

| Layer | Pilihan | Alasan |
|---|---|---|
| Frontend admin | Next.js 14 (App Router) + TypeScript + Tailwind + shadcn/ui | Cepat, SSR-ready, ekosistem besar |
| API | Node.js (NestJS) atau Go (Fiber) | NestJS untuk konsistensi TS, Fiber untuk performa |
| Database | PostgreSQL 15 | ACID, mature, mudah ops |
| Cache / queue | Redis | Rate limit, session, job queue |
| Auth | JWT + refresh token, MFA TOTP | Standar |
| Payment | Midtrans / Xendit | Populer di Indonesia, webhook-friendly |
| Hosting | VPS (Hetzner/DigitalOcean) + Docker Compose, atau Fly.io | Realistis untuk MVP |
| Reverse proxy | Caddy (auto HTTPS) | Zero-config TLS |
| Observability | Pino log + Sentry + Uptime Kuma | Ringan, cukup |
| CI/CD | GitHub Actions | Standar |

> **Catatan untuk OpenCode:** jika ragu, gunakan **NestJS + PostgreSQL + Prisma** karena ekosistem TS lebih konsisten dengan frontend.

## 4. Struktur Repo (monorepo)

```
asik-control-plane/
├── PRD.md
├── BLUEPRINT.md
├── docker-compose.yml
├── .env.example
├── README.md
├── apps/
│   ├── admin/                 # Next.js panel admin
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (auth)/login/
│   │   │   │   ├── (dashboard)/dashboard/
│   │   │   │   ├── (dashboard)/schools/
│   │   │   │   ├── (dashboard)/licenses/
│   │   │   │   ├── (dashboard)/invoices/
│   │   │   │   ├── (dashboard)/devices/
│   │   │   │   └── (dashboard)/audit/
│   │   │   ├── components/
│   │   │   ├── lib/
│   │   │   └── hooks/
│   │   └── package.json
│   ├── api/                   # NestJS API
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/
│   │   │   │   ├── licenses/
│   │   │   │   ├── schools/
│   │   │   │   ├── devices/
│   │   │   │   ├── heartbeats/
│   │   │   │   ├── events/
│   │   │   │   ├── invoices/
│   │   │   │   ├── payments/
│   │   │   │   └── audit/
│   │   │   ├── common/        # guards, decorators, filters
│   │   │   ├── prisma/
│   │   │   └── main.ts
│   │   └── package.json
│   └── shared/                # types + zod schemas shared
│       └── src/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
└── docs/
    ├── api.md
    └── ops.md
```

## 5. Data Model (Prisma)

```prisma
model Admin {
  id            String   @id @default(uuid())
  email         String   @unique
  passwordHash  String
  name          String
  role          Role     @default(SUPPORT)
  mfaSecret     String?
  mfaEnabled    Boolean  @default(false)
  active        Boolean  @default(true)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  auditLogs     AuditLog[]
}

enum Role {
  SUPER_ADMIN
  FINANCE
  SUPPORT
  AUDITOR
}

model School {
  id            String    @id @default(uuid())
  name          String
  npsn          String    @unique
  address       String?
  contactName   String?
  contactPhone  String?
  contactEmail  String?
  status        String    @default("active") // active | inactive | banned
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  licenses      License[]
  devices       Device[]
  events        UsageEvent[]
}

model License {
  id            String    @id @default(uuid())
  code          String    @unique              // ASIK-XXXX-XXXX-XXXX
  schoolId      String
  school        School    @relation(fields: [schoolId], references: [id])
  plan          String                        // basic | pro
  status        LicenseStatus @default(TRIAL)
  startDate     DateTime
  endDate       DateTime
  graceDays     Int       @default(7)
  maxDevices    Int       @default(1)
  priceMonthly  Int                          // dalam rupiah
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  devices       Device[]
  invoices      Invoice[]
}

enum LicenseStatus {
  TRIAL
  ACTIVE
  GRACE
  READ_ONLY
  SUSPENDED
  EXPIRED
}

model Device {
  id             String   @id @default(uuid())
  schoolId       String
  school         School   @relation(fields: [schoolId], references: [id])
  licenseId      String
  license        License  @relation(fields: [licenseId], references: [id])
  fingerprint    String
  appVersion     String
  lastHeartbeat  DateTime?
  lastIp         String?
  active         Boolean  @default(true)
  createdAt      DateTime @default(now())
  @@unique([licenseId, fingerprint])
}

model Heartbeat {
  id           String   @id @default(uuid())
  deviceId     String
  appVersion   String
  status       String   // ok | error
  lastSync     DateTime?
  errorSummary String?
  payload      Json
  createdAt    DateTime @default(now())
  @@index([deviceId, createdAt])
}

model UsageEvent {
  id         String   @id @default(uuid())
  schoolId   String
  school     School   @relation(fields: [schoolId], references: [id])
  deviceId   String?
  type       String   // lpj_draft_created | lpj_revised | lpj_finalized | lpj_exported
  payload    Json
  occurredAt DateTime
  createdAt  DateTime @default(now())
  @@index([schoolId, type, occurredAt])
}

model Invoice {
  id            String   @id @default(uuid())
  licenseId     String
  license       License  @relation(fields: [licenseId], references: [id])
  number        String   @unique
  amount        Int
  status        InvoiceStatus @default(DRAFT)
  dueDate       DateTime
  paidAt        DateTime?
  paymentRef    String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  @@index([status, dueDate])
}

enum InvoiceStatus {
  DRAFT
  SENT
  PAID
  OVERDUE
  CANCELLED
}

model AuditLog {
  id         String   @id @default(uuid())
  adminId    String
  admin      Admin    @relation(fields: [adminId], references: [id])
  action     String
  entity     String
  entityId   String
  before     Json?
  after      Json?
  ip         String?
  createdAt  DateTime @default(now())
  @@index([entity, entityId, createdAt])
}

model PaymentWebhook {
  id         String   @id @default(uuid())
  provider   String   // midtrans | xendit
  rawBody    Json
  signature  String?
  status     String   // received | processed | failed
  createdAt  DateTime @default(now())
  @@index([status, createdAt])
}
```

## 6. API Contracts

**Base URL:** `https://api.asik.id/v1`
**Format:** JSON. Auth via `Authorization: Bearer <token>` untuk endpoint admin. Endpoint device memakai `X-License-Code` + `X-Device-Fingerprint`.

### 6.1 Auth (admin)

```
POST /auth/login
  body: { email, password }
  res:  { accessToken, refreshToken, mfaRequired }

POST /auth/mfa/verify
  body: { email, code }
  res:  { accessToken, refreshToken }

POST /auth/refresh
  body: { refreshToken }
  res:  { accessToken }
```

### 6.2 License (admin)

```
GET    /licenses?status=&search=&page=&limit=
POST   /licenses
  body: { schoolId, plan, startDate, endDate, maxDevices, priceMonthly }
  res:  201 { license }

GET    /licenses/:id
PATCH  /licenses/:id
POST   /licenses/:id/suspend
  body: { reason }     // wajib
POST   /licenses/:id/reactivate
POST   /licenses/:id/extend
  body: { days }
```

### 6.3 Device

```
GET    /devices?licenseId=
POST   /devices/:id/deactivate
```

### 6.4 Heartbeat & Event (dari aplikasi lokal)

Semua endpoint ini **tidak** pakai JWT admin, tapi pakai header:

```
X-License-Code: ASIK-XXXX-XXXX-XXXX
X-Device-Fingerprint: <hash>
X-App-Version: 1.0.0
```

```
POST /device/activate
  body: { fingerprint, appVersion, hostname? }
  res:  { licenseToken, status, validUntil, readOnly }

POST /device/heartbeat
  body: { appVersion, status, lastSync?, errorSummary?, stats? }
  res:  { status, readOnly, validUntil, serverTime }

POST /device/events
  body: { events: [{ type, payload, occurredAt }] }
  res:  { accepted: <n> }
```

**Aturan bisnis `status` respons:**
- `active` → app full-access.
- `grace` → app full-access sampai `validUntil`, warning ditampilkan.
- `read_only` → app hanya bisa lihat & ekspor, tidak bisa bikin LPJ baru.
- `suspended` → app read_only + pesan.
- `expired` → app read_only.

### 6.5 Invoice (admin)

```
GET    /invoices?status=&schoolId=
POST   /invoices
  body: { licenseId, amount, dueDate }
GET    /invoices/:id
POST   /invoices/:id/cancel
```

### 6.6 Payment webhook (publik, signature verified)

```
POST /webhooks/payment/midtrans
POST /webhooks/payment/xendit
  - verify signature
  - match by invoice number / paymentRef
  - update invoice status
  - extend license on PAID
  - simpan raw body di PaymentWebhook
```

### 6.7 Admin management

```
GET    /admins
POST   /admins            // super admin only
PATCH  /admins/:id
POST   /admins/:id/deactivate
```

### 6.8 Audit

```
GET /audit?entity=&entityId=&adminId=&from=&to=
```

## 7. Alur (Sequence)

### 7.1 Aktivasi device

1. Operator buka ASIK lokal, masukkan kode lisensi.
2. App kirim `POST /device/activate` + fingerprint.
3. Server validasi:
   - lisensi ada & tidak `suspended/expired`,
   - jumlah device aktif < `maxDevices`.
4. Server catat `Device`, kembalikan `licenseToken` (JWT, exp = min(now+grace, endDate)).
5. App simpan token lokal.

### 7.2 Heartbeat

1. Tiap 30 menit app kirim heartbeat.
2. Server update `Device.lastHeartbeat`, simpan `Heartbeat` row.
3. Server cek status lisensi terkini.
4. Balas `{ status, readOnly, validUntil }`.
5. App menyesuaikan mode.

### 7.3 Suspend oleh admin

1. Super Admin klik "Suspend" + isi alasan.
2. Server update `License.status = SUSPENDED`, tulis `AuditLog`.
3. Pada heartbeat berikut, device menerima `readOnly: true`.

### 7.4 Pembayaran

1. Finance membuat invoice → status `SENT`.
2. Sekolah bayar via payment gateway.
3. Gateway kirim webhook → server verifikasi signature.
4. Server update invoice → `PAID`, extend `License.endDate += 1 month`, `License.status = ACTIVE`.
5. Audit log + notifikasi email.

### 7.5 Expiry (cron harian)

- Job 00:00 WIB:
  - `endDate < now` → `GRACE` (sampai `endDate + graceDays`)
  - `endDate + graceDays < now` → `READ_ONLY`
  - device tanpa heartbeat > `graceDays` → `READ_ONLY` (dipakai saat heartbeat berikutnya)
- Kirim reminder H-7, H-3, H-1.

## 8. Keamanan

- **HTTPS wajib** semua endpoint, termasuk webhook.
- **MFA TOTP** wajib untuk `SUPER_ADMIN` & `FINANCE`.
- **Rate limit:** login 5/menit/IP, heartbeat 120/menit/device, events 1000/menit/device.
- **Signature verification** untuk webhook payment (constant-time compare).
- **License token** ditandatangani JWT HS256 dengan secret terpisah dari auth admin.
- **Audit log** immutable (append-only, no delete endpoint).
- **Database** hanya listen di private network, bukan `0.0.0.0`.
- **Secrets** disimpan di `.env` (bukan commit) → rotasi kuartalan.
- **Password** hash dengan Argon2id.
- **PII minim:** tidak ada nama siswa, tidak ada NIK, tidak ada data keuangan.

## 9. Konfigurasi & Environment

`.env.example`:

```env
NODE_ENV=development
DATABASE_URL=postgresql://asik:asik@localhost:5432/asik
REDIS_URL=redis://localhost:6379
JWT_SECRET=change-me
JWT_LICENSE_SECRET=change-me-license
JWT_EXPIRES=15m
REFRESH_EXPIRES=7d
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
XENDIT_API_KEY=
XENDIT_CALLBACK_TOKEN=
ADMIN_BASE_URL=http://localhost:3000
API_BASE_URL=http://localhost:4000
DEFAULT_GRACE_DAYS=7
HEARTBEAT_INTERVAL_SECONDS=1800
```

## 10. Milestone

**Phase 1 — MVP (prioritas OpenCode):**
- [ ] Setup repo monorepo + Docker Compose (Postgres, Redis)
- [ ] Prisma schema + migration awal
- [ ] Auth admin (login, MFA, RBAC guard)
- [ ] CRUD School + License
- [ ] Endpoint `/device/activate`, `/device/heartbeat`, `/device/events`
- [ ] Endpoint admin suspend/reactivate + audit log
- [ ] Panel admin: login, list sekolah, list lisensi, aksi suspend
- [ ] Cron expiry
- [ ] Test e2e alur aktivasi → heartbeat → suspend → heartbeat

**Phase 2:**
- [ ] Invoice manual
- [ ] Webhook payment
- [ ] Extend otomatis dari invoice PAID
- [ ] Reminder email

**Phase 3:**
- [ ] Dashboard progres LPJ per sekolah
- [ ] Alert otomatis (lisensi hampir habis, device offline)

**Phase 4:**
- [ ] Analytics lanjutan, ekspor laporan

## 11. Aturan untuk OpenCode

1. **Baca `PRD.md` dulu** untuk konteks produk, lalu dokumen ini.
2. **Jangan menyimpan isi LPJ / data keuangan** di server pusat. Endpoint event hanya metadata.
3. **Semua endpoint admin wajib pakai guard** `@Roles(...)` + `RolesGuard`.
4. **Semua mutasi lisensi wajib tulis `AuditLog`.**
5. **Endpoint device** (`/device/*`) tidak pakai JWT admin; pakai header `X-License-Code` + `X-Device-Fingerprint`.
6. **Validasi input** pakai `zod` (di `apps/shared`).
7. **Error response format seragam:**
   ```json
   { "error": { "code": "LICENSE_SUSPENDED", "message": "..." } }
   ```
8. **Kode error wajib** di `apps/shared/src/errors.ts`. Contoh kode:
   `INVALID_CREDENTIALS`, `MFA_REQUIRED`, `LICENSE_NOT_FOUND`, `LICENSE_SUSPENDED`, `LICENSE_EXPIRED`, `DEVICE_LIMIT_REACHED`, `DEVICE_NOT_FOUND`, `INVALID_SIGNATURE`, `RATE_LIMITED`, `FORBIDDEN_ROLE`.
9. **Testing:** minimal e2e untuk alur aktivasi, heartbeat, suspend, payment webhook.
10. **Jangan hardcode** domain, secret, atau URL. Semua lewat env.
11. **Idempotensi webhook:** simpan `PaymentWebhook.id` / provider ref unik untuk mencegah double-extend.
12. **Cron** dijalankan sebagai modul terpisah (mis. `apps/api/src/jobs/`), bukan di handler request.

## 12. Referensi Tambahan

- Pola licensing komersial: [Zentitle](https://www.zentitle.com) (conceptual)
- Pola Dapodik: local service + sync ke server pusat
- Midtrans webhook spec: https://docs.midtrans.com/reference/http-notification
- Xendit webhook spec: https://developers.xendit.co/api-reference/#callbacks