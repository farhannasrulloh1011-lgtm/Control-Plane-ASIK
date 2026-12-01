# ADR: Rencana C — Lisensi, Aktivasi, dan Transisi

**Tanggal:** 2026-11-30  
**Status:** Diajukan / sebagian diimplementasikan di CP (tanpa commit/push)  
**Sumber kebenaran:** `administrasi-spj-bos/KEPUTUSAN-AKUN-LISENSI.md` §9 (revisi) + CONSTITUTION Licensing + `PROGRESS.md` revisi CP.

## Konteks

Kerangka lisensi perlu direkonsiliasi ke Rencana C tanpa restruktur inti. Konflik keputusan lama dicatat sebagai revisi; histori tidak dihapus.

## Keputusan

### 1. Format kode lisensi

- Format: `ASIK-<NPSN>-xxxx-xxxx`
  - `ASIK-` prefix tetap.
  - `<NPSN>`: 8 digit NPSN sekolah.
  - `xxxx-xxxx`: 2 segmen acak 4-hex lowercase (`[0-9a-f]{4}`), tidak diturunkan dari hardware/NPSN.
- `License.code` tetap `@unique`.
- **Kode lisensi terpisah dari barcode pembayaran** (QRIS/VA invoice manager CAS). Barcode pembayaran tidak menggantikan `License.code`.

### 2. Kebijakan masa berlaku

| Aksi | Status | End date | Catatan |
|---|---|---|---|
| Registrasi publik | `TRIAL` | `now + REGISTER_TRIAL_DAYS` | Perilaku trial tetap. |
| Create lisensi admin | `TRIAL` | dari DTO admin | Alur admin manual. |
| Reactivate/aktivasi | `ACTIVE` | `max(now, endDate aktif) + 1 tahun` | Rencana C: aktivasi memberi masa 1 tahun. |
| Webhook pembayaran PAID | `ACTIVE` | `max(now, endDate aktif) + 1 tahun` | Diselaraskan ke Rencana C (sebelumnya +1 bulan). |
| Extend manual | status tidak berubah | `endDate + days` | Alat admin; bukan aktivasi pembayaran. |

Konstanta/kebijakan dikodifikasi di `apps/api/src/modules/licenses/license-policy.ts`.

### 3. Peran & alur aktivasi (target)

- Manager CAS memberi instruksi; owner mengaktifkan lewat CP.
- Barcode QRIS/VA milik manager CAS disematkan di kartu lisensi (UI belum diimplementasi).
- Pembayaran: QRIS/VA invoice (Midtrans; invoice; webhook PAID; SUPER_ADMIN/FINANCE).

## Status implementasi CP (2026-11-30)

Sudah:
- Generator kode lisensi terpusat: `license-policy.ts`.
- `LicensesService.create/reactivate` dan `PublicRegisterService.register` memakai format Rencana C.
- `reactivate` set `ACTIVE + endDate +1 tahun` + AuditLog `REACTIVATE`.
- Webhook PAID diselaraskan ke `+1 tahun` (sebelumnya +1 bulan).
- Unit test policy: `apps/api/src/modules/licenses/license-policy.spec.ts`.

Belum:
- Barcode QRIS/VA di UI kartu lisensi.
- Peran `manager CAS` / alur owner-aktivasi lewat CP.
- ACTIVE auto-popup; styling `licTone=ok`.
- Keputusan final harga/durasi produk invoice bulanan vs tahunan (field `priceMonthly` masih ada).
- Migrasi kode lisensi lama.

## Migrasi kode lisensi lama

Kode lama: `ASIK-XXXX-XXXX-XXXX` (3 segmen, tanpa NPSN).

### Risiko
- Data lama tetap valid di DB (`String @unique`), tetapi tidak cocok format baru.
- Integrasi/dukungan yang menampilkan atau mencocokkan pola kode bisa salah asumsi.
- Registrasi publik lama mungkin sudah menerbitkan format lama sebelum patch ini.

### Opsi

1. **Grandfather (disarankan untuk fase awal)**
   - Kode lama tetap valid selamanya; tidak diubah.
   - Semua kode baru wajib format Rencana C.
   - Tambah validasi/pencarian yang menerima kedua pola selama masa transisi.
   - Kelebihan: tanpa downtime/migrasi data berisiko. Kekurangan: dua format hidup berdampingan.

2. **Backfill terkontrol**
   - Buat kode baru format Rencana C untuk lisensi lama, simpan pemetaan old->new di tabel migrasi/audit.
   - Komunikasikan kode baru ke sekolah/device; butuh window kompatibilitas.
   - Kelebihan: bersih jangka panjang. Kekurangan: operasional tinggi, risiko device terkunci.

3. **Dual-read, single-write**
   - Sistem menerima kode lama untuk lookup/aktivasi lama, tapi semua penerbitan baru hanya Rencana C.
   - Opsional backfill bertahap saat lisensi diperpanjang/diaktivasi ulang.

### Rekomendasi

Pakai **opsi 3**: dual-read + single-write sekarang, evaluasi backfill setelah semua lisensi lama tersentuh siklus aktivasi/pembayaran. Keputusan final butuh konfirmasi owner/operasional.

## Transisi permission owner/manager CAS

Keadaan saat ini:
- `reactivate`: `SUPER_ADMIN`.
- `extend`: `SUPER_ADMIN, FINANCE`.
- Webhook PAID: sistem (signature/token), menulis audit `adminId=null`.

Target Rencana C:
- Manager CAS memberi instruksi; owner mengaktifkan lewat CP.

Langkah transisi yang disarankan:
1. Tambah role `MANAGER_CAS` (atau setara) di RBAC dengan hak membuat/mengelola invoice & instruksi aktivasi, bukan aktivasi final tanpa jejak.
2. Tambah aktor owner sekolah (akun sekolah / device-bound approval) untuk aksi aktivasi final; endpoint terpisah dari admin reactivate.
3. Semua aktivasi mencatat AuditLog: aktor, sumber (manual/webhook/owner), kode lisensi, endDate sebelum/sesudah.
4. Tetap izinkan `SUPER_ADMIN` override darurat dengan audit reason.

## Catatan verifikasi

- `npx prisma validate --schema=prisma/schema.prisma` lulus.
- `node -r ts-node/register/transpile-only src/modules/licenses/license-policy.spec.ts` (dari `apps/api`) lulus: 10/10 PASS.
- Belum menjalankan full nest build/test suite workspace karena perubahan ini difokuskan pada policy + dokumentasi; jalankan `npm run build --workspace=apps/api` sebelum merge.