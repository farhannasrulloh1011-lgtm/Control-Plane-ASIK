"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function LicenseDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [lic, setLic] = useState<any>(null);
  const [quota, setQuota] = useState<any>(null);
  const [newLimit, setNewLimit] = useState("");
  const [err, setErr] = useState("");
  const [quotaMsg, setQuotaMsg] = useState("");

  async function loadQuota() {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${API}/licenses/${id}/ai-quota`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal load kuota");
      setQuota(data);
      setNewLimit(String(data.limit));
    } catch (e: any) {
      setQuotaMsg(e.message);
    }
  }

  async function load() {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${API}/licenses/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal load lisensi");
      setLic(data);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    if (id) { load(); loadQuota(); }
  }, [id]);

  async function suspend() {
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

  async function reactivate() {
    const token = localStorage.getItem("token");
    await fetch(`${API}/licenses/${id}/reactivate`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    load();
  }

  async function saveQuota() {
    const token = localStorage.getItem("token");
    try {
      setQuotaMsg("");
      const res = await fetch(`${API}/licenses/${id}/ai-quota`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ limit: Number(newLimit) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal simpan kuota");
      setQuota(data);
      setQuotaMsg("Limit tersimpan.");
    } catch (e: any) {
      setQuotaMsg(e.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Detail Lisensi</h1>
        <Link href="/licenses" className="text-primary hover:underline">← Kembali</Link>
      </div>
      {err && <div className="text-danger">{err}</div>}
      {lic && (
        <>
          <div className="glass-panel p-4 grid grid-cols-2 gap-3 text-sm">
            <div><b>Kode:</b> <span className="font-mono">{lic.code}</span></div>
            <div><b>Status:</b> <StatusBadge status={lic.status} /></div>
            <div><b>Paket:</b> {lic.plan}</div>
            <div><b>Max Device:</b> {lic.maxDevices}</div>
            <div><b>Mulai:</b> {lic.startDate?.slice(0,10)}</div>
            <div><b>Berakhir:</b> {lic.endDate?.slice(0,10)}</div>
            <div><b>Sekolah:</b> <Link href={`/schools/${lic.schoolId}`} className="text-primary hover:underline">{lic.school?.name}</Link></div>
            <div><b>Harga/Bulan:</b> Rp {lic.priceMonthly?.toLocaleString()}</div>
          </div>
          <div className="flex gap-2">
            {lic.status !== "SUSPENDED" ? (
              <button onClick={suspend} className="px-3 py-2 rounded-md bg-danger text-white hover:opacity-90 transition">Suspend</button>
            ) : (
              <button onClick={reactivate} className="px-3 py-2 rounded-md bg-success text-white hover:opacity-90 transition">Reaktivasi</button>
            )}
          </div>
          <div className="glass-panel p-4 space-y-3">
            <div className="text-lg font-medium">Kuota Generate Foto (AI)</div>
            {quota ? (
              <div className="text-sm space-y-1">
                <div><b>Limit:</b> {quota.limit} / 12 jam</div>
                <div><b>Terpakai:</b> {quota.used}</div>
                <div><b>Sisa:</b> {quota.remaining}</div>
                <div><b>Reset:</b> {new Date(quota.resetAt).toLocaleString()}</div>
              </div>
            ) : (
              <div className="text-sm text-text-low">Memuat kuota...</div>
            )}
            <div className="flex gap-2 items-center">
              <input className="glass-input max-w-32" type="number" min={0} value={newLimit} onChange={(e) => setNewLimit(e.target.value)} placeholder="Limit" />
              <button onClick={saveQuota} className="glass-btn-primary">Simpan Limit</button>
            </div>
            {quotaMsg && <div className="text-sm text-text-muted">{quotaMsg}</div>}
          </div>
          <div>
            <h2 className="text-lg font-semibold mb-2">Device Terdaftar</h2>
            <div className="glass-panel overflow-auto">
              <table className="glass-table">
                <thead>
                  <tr>
                    <th>Fingerprint</th>
                    <th>App Version</th>
                    <th>Last Heartbeat</th>
                    <th>Aktif</th>
                  </tr>
                </thead>
                <tbody>
                  {(lic.devices || []).map((d: any) => (
                    <tr key={d.id}>
                      <td className="font-mono text-xs">{d.fingerprint.slice(0,16)}...</td>
                      <td>{d.appVersion}</td>
                      <td>{d.lastHeartbeat ? new Date(d.lastHeartbeat).toLocaleString() : "-"}</td>
                      <td>{d.active ? "Ya" : "Tidak"}</td>
                    </tr>
                  ))}
                  {(lic.devices || []).length === 0 && <tr><td colSpan={4} className="text-center text-text-low">Belum ada device</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}