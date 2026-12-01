// Peta pesan error Postgres/Supabase -> apa yang harus diperbaiki.
// Dipakai scripts/doctor-admin.mjs dan scripts/bootstrap-db.mjs.

export const DB_HINTS = [
  [
    /tenant\/user .*not found/i,
    "Pooler tidak mengenal user `postgres.<ref>`. Aktifkan connection pooling " +
      "(Supabase Dashboard > Settings > Database > 'Enable connection pooling'), ATAU ubah ke " +
      "koneksi Direct: host db.<REF>.supabase.co:5432 dengan user `postgres`. " +
      "Proyek yang di-pause/dihapus juga memunculkan pesan ini.",
  ],
  [/password authentication failed/i, "User/password salah untuk host ini (reset di Settings > Database > Password)."],
  [/P2028|prepared statement/i, "Transaction pooling (port 6543) butuh `?pgbouncer=true` di DATABASE_URL."],
  [
    /Can't reach database server/i,
    "Host DB tidak menjawab. Kalau Supabase: pastikan proyek Active (tidak di-pause), connection " +
      "pooling aktif bila memakai host pooler, dan port sesuai (6543 transaction / 5432 session & Direct). " +
      "Coba jalankan query di SQL Editor dashboard.",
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
