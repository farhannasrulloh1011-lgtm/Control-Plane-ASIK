# PRD — ASIK Control Plane

> **Status:** Draft v1.0
> **Owner:** Founder ASIK
> **Terakhir diperbarui:** [isi tanggal]
> **Repo terkait:** `asik-control-plane`

## 1. Ringkasan Eksekutif

ASIK adalah aplikasi desktop hybrid (on-premise + web local) untuk membantu operator sekolah dasar menyusun LPJ BOS/BOSP. Model distribusi mengikuti pola Dapodik: aplikasi dipasang di komputer sekolah, berjalan lokal, dan sinkronisasi dengan server pusat.

**ASIK Control Plane** adalah sistem web terpusat (bukan aplikasi desktop kedua) untuk:
- Mengelola lisensi dan masa aktif sekolah
- Menerima heartbeat dan event penggunaan dari aplikasi lokal
- Menagih langganan dan mengelola status pembayaran
- Mengaktifkan / menonaktifkan akun user secara terkontrol

Dokumen ini menjelaskan **apa** yang dibangun. Detail teknis ada di `BLUEPRINT.md`.

## 2. Latar Belakang & Masalah

**Masalah bisnis saat ini:**
- Tanpa sistem lisensi, aplikasi komersial mudah dibajak/disebar ulang.
- Tanpa heartbeat, tim support tidak tahu kondisi aplikasi di sekolah tanpa remote.
- Tanpa panel penagihan, renewal bergantung pada ingatan, bukan data.
- Tanpa status aktivasi terpusat, user nakal bisa tetap memakai setelah berhenti langganan.

**Batasan konteks:**
- Operator sekolah sensitif terhadap isu "dimonitor", terutama karena menyangkut data keuangan.
- Koneksi internet sekolah tidak stabil.
- Tenggat LPJ BOS ketat; mematikan aplikasi karena telat bayar sehari = reputasi rusak.

## 3. Tujuan & Non-Tujuan

### Tujuan (Goals)
- **G1:** Bisa mengaktifkan & menonaktifkan lisensi sekolah dari satu panel.
- **G2:** Bisa melihat status aplikasi lokal (versi, last sync, error) tanpa remote ke sekolah.
- **G3:** Bisa mengelola masa aktif langganan dan integrasi pembayaran.
- **G4:** Bisa mengukur progres LPJ tiap sekolah (metadata, bukan isi).
- **G5:** Semua tindakan admin tercatat (audit log).

### Non-Tujuan (Out of Scope v1)
- Tidak membangun fitur analitik prediktif / ML.
- Tidak menyimpan isi LPJ atau data keuangan sekolah di server pusat.
- Tidak membangun aplikasi mobile.
- Tidak membangun remote desktop / remote control ke komputer sekolah.
- Tidak membangun gateway VPN.

## 4. Persona & Role

| Role | Deskripsi | Akses |
|---|---|---|
| **Super Admin** | Founder / owner | Semua, termasuk mengaktifkan & menonaktifkan lisensi, mengelola admin |
| **Finance** | Bagian keuangan | Lihat & kelola invoice, pembayaran, status langganan |
| **Support** | Tim teknis | Lihat heartbeat, versi, log error, buat tiket internal; **tidak bisa** ubah lisensi |
| **Auditor (read-only)** | Pihak ketiga / pengawas | Lihat semua data, tidak bisa mengubah apa pun |

**Prinsip:** least privilege. Setiap role hanya bisa aksinya masing-masing. Semua aksi tercatat di audit log.

## 5. Requirement Fungsional

### 5.1 Manajemen Lisensi (FR-LIC)

- **FR-LIC-01:** Super Admin bisa membuat lisensi baru untuk sekolah dengan field: nama sekolah, NPSN, kode lisensi unik, tanggal mulai, tanggal berakhir, max device.
- **FR-LIC-02:** Sistem generate kode lisensi dengan format `ASIK-XXXX-XXXX-XXXX`.
- **FR-LIC-03:** Super Admin bisa menonaktifkan lisensi (status `suspended`) dengan alasan wajib.
- **FR-LIC-04:** Super Admin bisa mengaktifkan kembali lisensi.
- **FR-LIC-05:** Lisensi punya status: `trial`, `active`, `grace`, `read_only`, `suspended`, `expired`.
- **FR-LIC-06:** Lisensi mengikat ke maksimal N device (hardware fingerprint).
- **FR-LIC-07:** Sistem memberi grace period (default 7 hari) setelah tanggal berakhir sebelum masuk `read_only`.

### 5.2 Aktivasi & Heartbeat (FR-HB)

- **FR-HB-01:** Aplikasi lokal bisa mengaktivasi diri dengan kode lisensi + fingerprint.
- **FR-HB-02:** Server mengembalikan token lisensi bertanda tangan (JWT) berisi masa aktif & status.
- **FR-HB-03:** Aplikasi lokal mengirim heartbeat berkala (default 30 menit).
- **FR-HB-04:** Heartbeat berisi: kode lisensi, versi app, status app, last sync, error ringan.
- **FR-HB-05:** Jika lisensi di `suspended`, server membalas instruksi agar app masuk mode `read_only`.
- **FR-HB-06:** Jika tidak ada heartbeat > grace period, app turun ke `read_only` secara lokal.
- **FR-HB-07:** Heartbeat tidak mengirim isi LPJ atau data keuangan.

### 5.3 Event Penggunaan (FR-EVT)

- **FR-EVT-01:** Aplikasi lokal mengirim event penggunaan: `lpj_draft_created`, `lpj_revised`, `lpj_finalized`, `lpj_exported`.
- **FR-EVT-02:** Event hanya berisi metadata (timestamp, ID dokumen anonim, sekolah), bukan isi.
- **FR-EVT-03:** Control plane menyimpan agregat per sekolah untuk dashboard progres.

### 5.4 Langganan & Penagihan (FR-BIL)

- **FR-BIL-01:** Setiap lisensi punya paket langganan (contoh: `basic`, `pro`).
- **FR-BIL-02:** Finance bisa membuat invoice manual.
- **FR-BIL-03:** Sistem menerima webhook dari payment gateway (Midtrans/Xendit).
- **FR-BIL-04:** Status invoice: `draft`, `sent`, `paid`, `overdue`, `cancelled`.
- **FR-BIL-05:** Saat invoice `paid`, lisensi otomatis diperpanjang sesuai paket.
- **FR-BIL-06:** Saat invoice `overdue` > grace period, lisensi masuk `grace` → `read_only`.
- **FR-BIL-07:** Sistem bisa mengirim pengingat email H-7, H-3, H-1 sebelum expired.

### 5.5 Manajemen Akun Sekolah (FR-USR)

- **FR-USR-01:** Super Admin bisa membuat & menonaktifkan akun sekolah.
- **FR-USR-02:** Status akun: `active`, `inactive`, `banned`.
- **FR-USR-03:** Akun `inactive` atau `banned` tidak bisa aktivasi/heartbeat.

### 5.6 Audit & Log (FR-LOG)

- **FR-LOG-01:** Semua aksi admin (create/update/delete/suspend) tercatat dengan timestamp, user, sebelum & sesudah.
- **FR-LOG-02:** Audit log tidak bisa dihapus, hanya bisa di-append.
- **FR-LOG-03:** Audit log bisa difilter per user, per aksi, per tanggal.

### 5.7 Dashboard (FR-DASH)

- **FR-DASH-01:** Dashboard menampilkan: total sekolah, lisensi aktif, lisensi akan expired 30 hari, invoice unpaid, app offline > 7 hari.
- **FR-DASH-02:** Per sekolah: status lisensi, versi app, last sync, jumlah LPJ finalized bulan ini.
- **FR-DASH-03:** Support bisa lihat log error ringan per device.

## 6. Requirement Non-Fungsional

- **NFR-01 (Keamanan):** HTTPS wajib. Panel admin wajib MFA untuk Super Admin & Finance. Rate limit semua endpoint publik. Database tidak pernah terekspos ke publik.
- **NFR-02 (Ketersediaan):** Server pusat target uptime 99.5%. Aplikasi lokal tetap berfungsi offline dengan cache lisensi minimal 7 hari.
- **NFR-03 (Performa):** Heartbeat response < 500ms p95. Dashboard load < 2s untuk 500 sekolah.
- **NFR-04 (Privasi):** Tidak ada PII siswa atau data keuangan sekolah di server pusat. Event hanya metadata operasional.
- **NFR-05 (Auditabilitas):** Semua mutasi lisensi & pembayaran wajib masuk audit log.
- **NFR-06 (Skalabilitas):** Desain untuk 5.000 sekolah tanpa perubahan arsitektur besar.
- **NFR-07 (Operasional):** Deployment via CI/CD, backup database harian.

## 7. Metrik Keberhasilan

Diukur setelah 3–6 bulan berjalan:

| Metrik | Target |
|---|---|
| Revenue leakage turun | ≥ 30% (sekolah menunggak terdeteksi lebih cepat) |
| Waktu support per kasus | Turun ≥ 40% (tidak perlu remote) |
| Renewal rate | Naik ≥ 15% |
| Instalasi tidak sah dinonaktifkan | 100% terdeteksi dalam 30 hari |

Jika tidak ada perbaikan di minimal 2 metrik ini, evaluasi ulang scope.

## 8. Risiko & Mitigasi

| Risiko | Mitigasi |
|---|---|
| Operator sekolah menolak "dimonitor" | Kontrak jelas: telemetri hanya metadata, bukan isi LPJ |
| Internet sekolah mati saat tenggat LPJ | Grace period 7–30 hari + mode `read_only`, bukan mati total |
| Payment gateway down | Fallback invoice manual + webhook retry |
| Kebocoran lisensi | Hardware fingerprint + seat limit + auto-suspend |
| Admin salah nonaktifkan | Audit log + konfirmasi dua langkah + izin ketat |

## 9. Rencana Rilis

- **MVP (Phase 1):** Lisensi, aktivasi, heartbeat, suspend, panel admin basic, audit log.
- **Phase 2:** Invoice manual, integrasi payment gateway, dashboard.
- **Phase 3:** Event usage & dashboard progres LPJ.
- **Phase 4:** Analytics lanjutan, alert otomatis.

## 10. Referensi

- Blueprint teknis: `BLUEPRINT.md`
- Kebijakan privasi: (lampiran)
- Kontrak pelanggan: (lampiran)