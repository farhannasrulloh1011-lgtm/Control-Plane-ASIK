"use client";

import { useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function SchoolsPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  async function load() {
    const token = localStorage.getItem("token");
    fetch(`${API}/schools`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setErr(e.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function hapus(id: string, name: string) {
    if (!confirm(`Hapus sekolah "${name}" beserta SEMUA data (lisensi, device, invoice)? Tidak bisa dibatalkan.`)) return;
    const token = localStorage.getItem("token");
    const res = await fetch(`${API}/schools/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr(d.message || "Gagal hapus");
      return;
    }
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Sekolah</h1>
        <a href="/schools/new" className="glass-btn-primary">+ Tambah Sekolah</a>
      </div>
      {err && <div className="text-danger">{err}</div>}
      <div className="glass-panel overflow-auto">
        <table className="glass-table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>NPSN</th>
              <th>Status</th>
              <th>Kontak</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items || []).map((s: any) => (
              <tr key={s.id}>
                <td><a href={`/schools/${s.id}`} className="text-primary hover:underline">{s.name}</a></td>
                <td>{s.npsn}</td>
                <td><StatusBadge status={s.status} /></td>
                <td>{s.contactEmail || "-"}</td>
                <td><button onClick={() => hapus(s.id, s.name)} className="text-danger hover:underline">Hapus</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}