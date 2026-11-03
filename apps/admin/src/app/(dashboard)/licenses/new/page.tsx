"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function NewLicensePage() {
  const router = useRouter();
  const [schools, setSchools] = useState<any[]>([]);
  const [form, setForm] = useState({
    schoolId: "",
    plan: "basic",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    maxDevices: 1,
    graceDays: 7,
    priceMonthly: 100000,
  });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    fetch(`${API}/schools`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setSchools(d.items || []));
  }, []);

  async function onSubmit(e: any) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const payload = {
        ...form,
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
        maxDevices: Number(form.maxDevices),
        graceDays: Number(form.graceDays),
        priceMonthly: Number(form.priceMonthly),
      };
      const res = await fetch(`${API}/licenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal buat lisensi");
      router.push("/licenses");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold mb-4">Buat Lisensi</h1>
      <form onSubmit={onSubmit} className="glass-panel p-4 space-y-3">
        <select className="glass-input" value={form.schoolId} onChange={(e) => setForm({ ...form, schoolId: e.target.value })} required>
          <option value="">Pilih Sekolah</option>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.npsn})
            </option>
          ))}
        </select>
        <select className="glass-input" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
          <option value="basic">basic</option>
          <option value="pro">pro</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" className="glass-input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <input type="date" className="glass-input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input type="number" className="glass-input" placeholder="Max Device" value={form.maxDevices} onChange={(e) => setForm({ ...form, maxDevices: Number(e.target.value) })} />
          <input type="number" className="glass-input" placeholder="Grace Days" value={form.graceDays} onChange={(e) => setForm({ ...form, graceDays: Number(e.target.value) })} />
          <input type="number" className="glass-input" placeholder="Harga/Bulan" value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: Number(e.target.value) })} />
        </div>
        {err && <div className="text-danger text-sm">{err}</div>}
        <button disabled={loading} className="glass-btn-primary disabled:opacity-50">{loading ? "Menyimpan..." : "Buat Lisensi"}</button>
      </form>
    </div>
  );
}