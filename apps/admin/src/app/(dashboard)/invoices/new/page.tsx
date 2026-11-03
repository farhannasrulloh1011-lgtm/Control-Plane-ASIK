"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function NewInvoicePage() {
  const router = useRouter();
  const [licenses, setLicenses] = useState<any[]>([]);
  const [form, setForm] = useState({
    licenseId: "",
    amount: 100000,
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    fetch(`${API}/licenses?limit=100`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => setLicenses(d.items || []));
  }, []);

  async function onSubmit(e: any) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API}/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          licenseId: form.licenseId,
          amount: Number(form.amount),
          dueDate: new Date(`${form.dueDate}T00:00:00`).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal buat invoice");
      router.push("/invoices");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold mb-4">Buat Invoice</h1>
      <form onSubmit={onSubmit} className="glass-panel p-4 space-y-3">
        <select
          className="glass-input"
          value={form.licenseId}
          onChange={(e) => setForm({ ...form, licenseId: e.target.value })}
          required
        >
          <option value="">Pilih Lisensi</option>
          {licenses.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} — {l.school?.name} ({l.status})
            </option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          className="glass-input"
          placeholder="Nominal (Rp)"
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
          required
        />
        <input
          type="date"
          className="glass-input"
          value={form.dueDate}
          onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
          required
        />
        {err && <div className="text-danger text-sm">{err}</div>}
        <button disabled={loading} className="glass-btn-primary disabled:opacity-50">
          {loading ? "Menyimpan..." : "Buat Invoice"}
        </button>
      </form>
    </div>
  );
}
