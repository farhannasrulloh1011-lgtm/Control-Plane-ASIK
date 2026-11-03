"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import StatusBadge from "@/components/StatusBadge";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function SchoolDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [school, setSchool] = useState<any>(null);
  const [licenses, setLicenses] = useState<any[]>([]);
  const [err, setErr] = useState("");

  async function load() {
    const token = localStorage.getItem("token");
    try {
      const [sRes, lRes] = await Promise.all([
        fetch(`${API}/schools/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API}/licenses?schoolId=${id}`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const s = await sRes.json();
      const l = await lRes.json();
      if (!sRes.ok) throw new Error(s.message || "Gagal load sekolah");
      setSchool(s);
      setLicenses(l.items || []);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Detail Sekolah</h1>
        <Link href="/schools" className="text-primary hover:underline">← Kembali</Link>
      </div>
      {err && <div className="text-danger">{err}</div>}
      {school && (
        <div className="glass-panel p-4 grid grid-cols-2 gap-3 text-sm">
          <div><b>Nama:</b> {school.name}</div>
          <div><b>NPSN:</b> {school.npsn}</div>
          <div><b>Status:</b> <StatusBadge status={school.status} /></div>
          <div><b>Kontak Email:</b> {school.contactEmail || "-"}</div>
          <div className="col-span-2"><b>Alamat:</b> {school.address || "-"}</div>
        </div>
      )}
      <div>
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold">Lisensi</h2>
          <Link href="/licenses/new" className="text-sm text-primary hover:underline">+ Buat Lisensi</Link>
        </div>
        <div className="glass-panel overflow-auto">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Paket</th>
                <th>Status</th>
                <th>Mulai</th>
                <th>Berakhir</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {licenses.map((l) => (
                <tr key={l.id}>
                  <td className="font-mono">{l.code}</td>
                  <td>{l.plan}</td>
                  <td><StatusBadge status={l.status} /></td>
                  <td>{l.startDate?.slice(0,10)}</td>
                  <td>{l.endDate?.slice(0,10)}</td>
                  <td><Link href={`/licenses/${l.id}`} className="text-primary hover:underline">Detail</Link></td>
                </tr>
              ))}
              {licenses.length === 0 && <tr><td colSpan={6} className="text-center text-text-low">Belum ada lisensi</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}