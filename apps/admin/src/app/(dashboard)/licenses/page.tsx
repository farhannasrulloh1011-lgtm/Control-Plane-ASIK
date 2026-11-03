"use client";

import { useEffect, useState } from "react";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function LicensesPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  async function load() {
    const token = localStorage.getItem("token");
    const res = await fetch(`${API}/licenses`, { headers: { Authorization: `Bearer ${token}` } });
    setData(await res.json());
  }

  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, []);

  async function suspend(id: string) {
    const token = localStorage.getItem("token");
    const reason = prompt("Alasan suspend:");
    if (!reason) return;
    await fetch(`${API}/licenses/${id}/suspend`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason }),
    });
    load();
  }

  async function reactivate(id: string) {
    const token = localStorage.getItem("token");
    await fetch(`${API}/licenses/${id}/reactivate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Lisensi</h1>
        <a href="/licenses/new" className="glass-btn-primary">+ Buat Lisensi</a>
      </div>
      {err && <div className="text-danger">{err}</div>}
      <div className="glass-panel overflow-auto">
        <table className="glass-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Sekolah</th>
              <th>Paket</th>
              <th>Status</th>
              <th>Berlaku</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items || []).map((l: any) => (
              <tr key={l.id}>
                <td className="font-mono"><a href={`/licenses/${l.id}`} className="text-primary hover:underline">{l.code}</a></td>
                <td><a href={`/schools/${l.schoolId}`} className="text-primary hover:underline">{l.school?.name}</a></td>
                <td>{l.plan}</td>
                <td><StatusBadge status={l.status} /></td>
                <td>{l.endDate?.slice(0, 10)}</td>
                <td className="space-x-2">
                  {l.status !== "SUSPENDED" ? (
                    <button onClick={() => suspend(l.id)} className="text-danger hover:underline">Suspend</button>
                  ) : (
                    <button onClick={() => reactivate(l.id)} className="text-success hover:underline">Reaktivasi</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}