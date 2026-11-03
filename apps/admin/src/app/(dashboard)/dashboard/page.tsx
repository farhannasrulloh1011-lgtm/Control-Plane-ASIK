"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function DashboardPage() {
  const [stats, setStats] = useState({ schools: 0, licenses: 0, active: 0, suspended: 0 });
  const [err, setErr] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("token");
    Promise.all([
      fetch(`${API}/schools`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
      fetch(`${API}/licenses`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()),
    ])
      .then(([s, l]) => {
        const items = l.items || [];
        setStats({
          schools: s.total || (s.items || []).length,
          licenses: l.total || items.length,
          active: items.filter((x: any) => x.status === "ACTIVE" || x.status === "TRIAL").length,
          suspended: items.filter((x: any) => x.status === "SUSPENDED").length,
        });
      })
      .catch((e) => setErr(e.message));
  }, []);

  const cards = [
    { label: "Sekolah", value: stats.schools, href: "/schools" },
    { label: "Total Lisensi", value: stats.licenses, href: "/licenses" },
    { label: "Aktif / Trial", value: stats.active, href: "/licenses" },
    { label: "Suspended", value: stats.suspended, href: "/licenses" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-text-high">Dashboard</h1>
        <p className="text-text-low">Ringkasan kontrol lisensi ASIK</p>
      </div>
      {err && <div className="text-danger">{err}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="glass-panel p-4 hover:bg-surface-muted transition">
            <div className="text-text-low text-sm">{c.label}</div>
            <div className="text-3xl font-semibold mt-1 text-text-high">{c.value}</div>
          </Link>
        ))}
      </div>
      <div className="glass-panel p-4">
        <div className="text-lg font-medium">Aksi Cepat</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/schools/new" className="glass-btn-primary">+ Tambah Sekolah</Link>
          <Link href="/licenses/new" className="glass-btn-primary">+ Buat Lisensi</Link>
          <Link href="/audit" className="glass-btn">Lihat Audit Log</Link>
        </div>
      </div>
    </div>
  );
}