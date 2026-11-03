"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function NewSchoolPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", npsn: "", address: "", contactName: "", contactPhone: "", contactEmail: "" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: any) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API}/schools`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal buat sekolah");
      router.push("/schools");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold mb-4">Tambah Sekolah</h1>
      <form onSubmit={onSubmit} className="glass-panel p-4 space-y-3">
        <input className="glass-input" placeholder="Nama Sekolah" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input className="glass-input" placeholder="NPSN" value={form.npsn} onChange={(e) => setForm({ ...form, npsn: e.target.value })} required />
        <input className="glass-input" placeholder="Alamat" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <input className="glass-input" placeholder="Nama Kontak" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
        <input className="glass-input" placeholder="No. HP Kontak" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
        <input className="glass-input" placeholder="Email Kontak" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
        {err && <div className="text-danger text-sm">{err}</div>}
        <button disabled={loading} className="glass-btn-primary disabled:opacity-50">{loading ? "Menyimpan..." : "Simpan"}</button>
      </form>
    </div>
  );
}