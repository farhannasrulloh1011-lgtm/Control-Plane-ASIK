# PROMPT: Fitur "Sinkronisasi Data" (Push/Pull) antara Aplikasi LPJ (User) dengan ASIK Control Plane

Copas prompt ini ke sesi/agent yang mengerjakan aplikasi LPJ (`spj-frontend`) ya.

```text
Kamu adalah agent yang bertanggung jawab mengerjakan aplikasi ASIK (aplikasi LPJ/SPJ BOS/BOSP) yang berada di repo `spj-frontend`.

Tugas utama: Tambahkan fitur "Sinkronisasi Data" dengan konsep SIMPAN (Push) dan PENYELARASAN (Pull/Sync) antara aplikasi LPJ user dengan ASIK Control Plane.

## Konteks
- ASIK Control Plane sudah menyediakan endpoint untuk sinkronisasi:
  - POST /device/sync/push  (header: X-License-Code, X-Device-Fingerprint)
  - GET  /device/sync/pull  (header: X-License-Code, X-Device-Fingerprint)
  - GET  /device/sync/status (header: X-License-Code, X-Device-Fingerprint)
- Autentikasi/sinkronisasi menggunakan KODE LISENSI + DEVICE FINGERPRINT (sudah ada pola serupa di aplikasi untuk heartbeat).
- Control Plane TIDAK boleh menyimpan isi LPJ/BKU/nominal transaksi/dokumen hasil generate. Hanya metadata & konfigurasi sekolah.

## Tujuan
Buat halaman/fitur "Sinkronisasi Data" di menu Pengaturan aplikasi LPJ agar user bisa:
1. Menghubungkan aplikasi ke Control Plane lewat Kode Lisensi + Device Fingerprint
2. "Simpan ke Server" (PUSH) - mengirim snapshot konfigurasi lokal ke Control Plane
3. "Penyelarasan Data" (PULL) - menarik pembaruan dari Control Plane ke aplikasi lokal

## Aturan Whitelist (PENTING)
HANYA data berikut yang boleh dikirim via PUSH:

- dataSekolah
- profilSekolah
- pejabatSekolah
- daftarGuru
- daftarTendik
- auth_user
- pengaturanAplikasi (hanya jika ada, bersifat non-sensitif)

JANGAN KIRIM:
- BKU / transaksi / noBukti / nominal / realisasi
- Dokumen LPJ yang sudah digenerate (file/docx/pdf)
- Upload mentah yang berkaitan keuangan
- Kredensial sensitif apapun

## Desain UI
Tambahkan tab/halaman baru di Pengaturan:
Judul: "Sinkronisasi Data"
Deskripsi: "Sinkronisasi konfigurasi sekolah antara aplikasi ini dengan ASIK Control Plane"

Bagian-bagian:
- Status Koneksi
  - Kode Lisensi: [input] atau tampil jika sudah tersimpan
  - Device Fingerprint: tampil (bisa auto-generate jika belum ada, simpan di localStorage spj_device_fingerprint)
  - Status: Terhubung / Belum Terhubung / Lisensi Tidak Valid
- Aksi
  - [Simpan ke Server] (Push) -> kirim snapshot whitelist
  - [Penyelarasan Data] (Pull) -> tarik update dari server
- Riwayat
  - Terakhir disimpan: ...
  - Terakhir diselaraskan: ...

Gunakan style konsisten dengan UI aplikasi LPJ yang sudah ada (Tailwind/shadcn-like atau style existing).

## Implementasi Teknis
Buat file baru:
- src/services/syncService.js
  Fungsi:
  - getFingerprint() -> generate/ambil spj_device_fingerprint (UUID v4 sederhana atau crypto.randomUUID)
  - getLicenseCode() -> ambil dari spj_license_code (localStorage)
  - setLicenseCode(code)
  - collectSnapshot() -> ambil hanya whitelist dari storageHelper.get / localStorage dengan prefix spj_
  - pushSnapshot() -> POST /device/sync/push
  - pullUpdates() -> GET /device/sync/pull
  - getStatus() -> GET /device/sync/status
  - sha256 sederhana atau pakai SubtleCrypto.digest('SHA-256') untuk checksum

Header wajib untuk request device:
- 'Content-Type': 'application/json'
- 'X-License-Code': <kode lisensi>
- 'X-Device-Fingerprint': <fingerprint>
- 'X-App-Version': baca dari package.json atau '1.0.0'

Base URL API: pakai env VITE_API_BASE_URL atau config yang ada. Default: http://localhost:4000

## Alur Push
1. Cek koneksi (ada licenseCode + fingerprint)
2. collectSnapshot() ambil whitelist
3. hitung checksum (sha256 JSON snapshot)
4. POST ke /device/sync/push dengan body: { snapshot, checksum, appVersion }
5. Tampilkan toast sukses/gagal + update "Terakhir disimpan"

## Alur Pull
1. GET /device/sync/pull
2. Jika ada updates (object non-empty), tampilkan konfirmasi:
   "Ada pembaruan konfigurasi dari ASIK Control Plane. Terapkan ke aplikasi ini?"
   - Ya -> terapkan HANYA key yang ada di whitelist. Gunakan storageHelper.set untuk setiap key. Tampilkan toast sukses. Update "Terakhir diselaraskan".
   - Tidak -> batalkan, jangan ubah localStorage
3. Jika tidak ada updates -> tampilkan "Tidak ada pembaruan untuk diselaraskan"

## Aturan Penting
- SELALU minta konfirmasi sebelum meng-overwrite data lokal saat PULL
- Hanya overwrite key yang termasuk whitelist
- Jangan hapus key lain di localStorage
- Simpan metadata sync di localStorage: spj_sync_last_push, spj_sync_last_pull
- Tampilkan pesan error yang jelas jika lisensi tidak valid / device limit / suspended
- Jangan sync saat offline (cek navigator.onLine) dan tampilkan pesan
- Fingerprint harus konsisten (jangan digenerate ulang tiap push)

## Testing
Setelah selesai, pastikan:
- Bisa hubungkan dengan kode lisensi
- Push berhasil mengirim snapshot (hanya whitelist)
- Pull menampilkan konfirmasi sebelum apply
- Data lokal aman (BKU/LPJ tidak berubah)
- Status terakhir tersimpan

Fokus hanya pada fitur ini. Jangan ubah alur login yang ada saat ini kecuali benar-benar diperlukan.
``` 
