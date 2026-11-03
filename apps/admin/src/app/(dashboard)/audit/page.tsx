"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function AuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [filters, setFilters] = useState({ entity: "", action: "", from: "", to: "" });

  async function load() {
    const token = localStorage.getItem("token");
    setErr("");
    try {
      const params = new URLSearchParams();
      if (filters.entity) params.append("entity", filters.entity);
      if (filters.action) params.append("action", filters.action);
      if (filters.from) params.append("from", filters.from);
      if (filters.to) params.append("to", filters.to);
      const res = await fetch(`${API}/audit?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Gagal load audit log");
      setLogs(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setErr(e.message);
      setLogs([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Audit Log</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-low">{logs.length} baris</span>
          <button onClick={load} className="glass-btn">Refresh</button>
        </div>
      </div>
      <div className="glass-panel p-3 flex flex-wrap gap-2 text-sm">
        <input className="glass-input !w-auto flex-1 min-w-40" placeholder="Entity (School/License)" value={filters.entity} onChange={(e) => setFilters({ ...filters, entity: e.target.value })} />
        <input className="glass-input !w-auto flex-1 min-w-40" placeholder="Action (CREATE/SUSPEND)" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} />
        <input type="date" className="glass-input !w-auto" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
        <input type="date" className="glass-input !w-auto" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        <button onClick={load} className="glass-btn-primary">Filter</button>
      </div>
      {err && <div className="text-danger">{err}</div>}
      <div className="glass-panel overflow-auto">
        <table className="glass-table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Admin</th>
              <th>Aksi</th>
              <th>Entity</th>
              <th>Entity ID</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td>{new Date(log.createdAt).toLocaleString()}</td>
                <td>{log.admin?.email || (log.adminId ? log.adminId : "system")}</td>
                <td>{log.action}</td>
                <td>{log.entity}</td>
                <td className="font-mono text-xs">{log.entityId}</td>
                <td>{log.ip || "-"}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="text-center text-text-low">Tidak ada log</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}