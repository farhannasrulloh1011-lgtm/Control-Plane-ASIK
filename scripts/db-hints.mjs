// Peta pesan error Postgres/Supabase -> apa yang harus diperbaiki.
// Dipakai scripts/doctor-admin.mjs dan scripts/bootstrap-db.mjs.

export const DB_HINTS = [
  [
    /tenant\/user .*not found/i,
    "Pooler tidak bisa mencocokkan HOST + USERNAME ke sebuah proyek. Hampir selalu salah satu dari:\n" +
      "       (a) host pooler diketik sendiri — formatnya `aws-<N>-<region>.pooler.supabase.com` dan " +
      "`<N>` adalah index klaster pooler, bukan bagian region; `aws-0` bukan default aman. " +
      "Salin persis dari dialog Connect.\n" +
      "       (b) username shared pooler harus `postgres.<PROJECT-REF>` (Direct/dedicated: `postgres`).\n" +
      "       (c) region host bukan region proyek ini, atau proyek di-pause/dihapus.\n" +
      "       Paling gampang: pakai koneksi Direct -> `db.<REF>.supabase.co:5432`, user `postgres`.",
  ],
  [/password authentication failed/i, "User/password DB salah. Reset di Settings > Database > Reset database password."],
  [/P2028|prepared statement/i, "Transaction pooling (port 6543) butuh `?pgbouncer=true` di DATABASE_URL."],
  [
    /Can't reach database server/i,
    "Host DB tidak menjawab. Kalau Supabase: pastikan proyek Active (tidak di-pause), connection " +
      "pooling aktif bila memakai host pooler, dan port sesuai (6543 transaction / 5432 session & Direct). " +
      "Coba jalankan query di SQL Editor dashboard.",
  ],
  [
    /Can't reach database server at `?db\./i,
    "Host Direct (db.<ref>.supabase.co) tidak menjawab. Dua sebab tersering:\n" +
      "       (a) baru saja 'Reset database password' -> Supabase me-restart database 1-3 menit; tunggu lalu " +
      "coba lagi (cek status service di dashboard harus Healthy).\n" +
      "       (b) jaringan IPv6: host Direct punya record AAAA, sedangkan Supabase tidak melayani IPv6. " +
      "Coba `getent ahosts db.<ref>.supabase.co`; kalau keluar IPv6, pakai Session pooler (host " +
      "aws-<N>-<region>.pooler.supabase.com:5432, user postgres.<REF>) yang IPv4-only - salin dari dialog Connect.",
  ],
  [/ECONNREFUSED/i, "Host hidup tapi port menolak koneksi (port/firewall salah)."],
  [/ENOTFOUND/i, "Nama host tidak ditemukan (ref/nama host salah ketik)."],
  [
    /relation .* does not exist|table .* does not exist/i,
    "Koneksi OK tapi schema belum ada. Jalankan `npx prisma migrate deploy --schema=prisma/schema.prisma`.",
  ],
];

// Saran tambahan khusus database lokal (postgres embedded).
export const LOCAL_HINTS = [
  [/Can't reach database server|ECONNREFUSED/i, "Untuk postgres embedded: jalankan `npm run db:dev` lebih dulu (data di .pgdata)."],
];

/** Ambil saran yang cocok untuk teks error. isLocal=true menambah hint db:dev. */
export function hintsFor(text, isLocal = false) {
  const set = isLocal ? [...DB_HINTS, ...LOCAL_HINTS] : DB_HINTS;
  return set.filter(([re]) => re.test(text)).map(([, hint]) => hint);
}

/** Kumpulkan pesan error Prisma yang biasanya tersebar di beberapa field. */
export function errorText(e) {
  return [e?.name, e?.code, e?.error?.message, e?.message, String(e)].filter((x) => typeof x === "string").join(" | ");
}

/** Samarkan kredensial sebelum teks apa pun dicetak. */
export function redact(text) {
  return String(text)
    .replace(/\w+:\/\/[^\s"']+/g, "<URL disembunyikan>")
    .replace(/(password|pwd)=[^&\s"']+/gi, "$1=***");
}
