"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function InvoicesPage() {
  const [data, setData] = useState<any>(null);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const token = localStorage.getItem("token");
    setErr("");
    try {
      const params = new URLSearchParams();
      if (status) params.append("status", status);
      const res = await fetch(`${API}/invoices?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal load invoice");
      setData(json);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [status]);

  async function cancel(id: string) {
    const token = localStorage.getItem("token");
    if (!confirm("Batalkan invoice ini?")) return;
    const res = await fetch(`${API}/invoices/${id}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setErr(json.message || "Gagal membatalkan invoice");
      return;
    }
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Invoice</h1>
        <Link href="/invoices/new" className="glass-btn-primary">+ Buat Invoice</Link>
      </div>
      <div className="flex items-center gap-2 mb-4">
        <select className="glass-input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Semua status</option>
          <option value="SENT">SENT</option>
          <option value="PAID">PAID</option>
          <option value="OVERDUE">OVERDUE</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
        <span className="text-sm text-text-low">{data?.total ?? 0} invoice</span>
      </div>
      {err && <div className="text-danger mb-3">{err}</div>}
      <div className="glass-panel overflow-auto">
        <table className="glass-table">
          <thead>
            <tr>
              <th>Nomor</th>
              <th>Sekolah</th>
              <th>Lisensi</th>
              <th>Nominal</th>
              <th>Status</th>
              <th>Jatuh Tempo</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items || []).map((inv: any) => (
              <tr key={inv.id}>
                <td className="font-mono text-xs">{inv.number}</td>
                <td>
                  <Link href={`/schools/${inv.license?.school?.id}`} className="text-primary hover:underline">
                    {inv.license?.school?.name}
                  </Link>
                </td>
                <td className="font-mono text-xs">{inv.license?.code}</td>
                <td>Rp {inv.amount?.toLocaleString("id-ID")}</td>
                <td><StatusBadge status={inv.status} /></td>
                <td>{inv.dueDate?.slice(0, 10)}</td>
                <td>
                  {inv.status === "SENT" || inv.status === "OVERDUE" ? (
                    <button onClick={() => cancel(inv.id)} className="text-danger hover:underline">Batalkan</button>
                  ) : (
                    <span className="text-text-low">-</span>
                  )}
                </td>
              </tr>
            ))}
            {(data?.items || []).length === 0 && (
              <tr><td colSpan={7} className="text-center text-text-low">Belum ada invoice</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
