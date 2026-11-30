"use client";

import { useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function SchoolsPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const items: any[] = data?.items || [];
  const allChecked = items.length > 0 && selected.length === items.length;

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAll() {
    setSelected(allChecked ? [] : items.map((s: any) => s.id));
  }

  async function load() {
    const token = localStorage.getItem("token");
    fetch(`${API}/schools`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        // Buang id terpilih yang sudah tidak ada di halaman aktif (mis. setelah hapus/reload).
        const ids = new Set((d?.items || []).map((s: any) => s.id));
        setSelected((prev) => prev.filter((id) => ids.has(id)));
      })
      .catch((e) => setErr(e.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function hapusTerpilih() {
    if (selected.length === 0) return;
    if (!confirm(`Hapus ${selected.length} sekolah beserta SEMUA datanya? Tidak bisa dibatalkan.`)) return;
    const token = localStorage.getItem("token");
    const res = await fetch(`${API}/schools/bulk-delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids: selected }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(d.message || "Gagal hapus");
      return;
    }
    const gagal = (d.results || []).filter((r: any) => !r.deleted);
    if (gagal.length > 0) setErr(`${gagal.length} gagal dihapus`);
    setSelected([]);
    load();
  }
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
        <div className="flex gap-2">
          {selected.length > 0 && (
            <button onClick={hapusTerpilih} className="px-3 py-2 rounded-md bg-danger text-white hover:opacity-90 transition text-sm">Hapus terpilih ({selected.length})</button>
          )}
          <a href="/schools/new" className="glass-btn-primary">+ Tambah Sekolah</a>
        </div>
      </div>
      {err && <div className="text-danger">{err}</div>}
      <div className="glass-panel overflow-auto">
        <table className="glass-table">
          <thead>
            <tr>
              <th><input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Pilih semua" /></th>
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
                <td><input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} aria-label={`Pilih ${s.name}`} /></td>
                <td><a href={`/schools/${s.id}`} className="text-primary hover:underline">{s.name}</a></td>
                <td>{s.npsn}</td>
                <td><StatusBadge status={s.status} /></td>
                <td>{s.contactEmail || "-"}</td>
                <td><button onClick={() => hapus(s.id, s.name)} title="Hapus sekolah" aria-label={`Hapus ${s.name}`} className="text-danger hover:opacity-70 transition">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
                </button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}