"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BatikBackground from "@/components/BatikBackground";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const nav = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/schools", label: "Sekolah" },
  { href: "/licenses", label: "Lisensi" },
  { href: "/invoices", label: "Invoice" },
  { href: "/audit", label: "Audit Log" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }
    setOk(true);
  }, []);

  if (!ok) return null;

  async function logout() {
    const refreshToken = localStorage.getItem("refreshToken");
    localStorage.removeItem("token");
    localStorage.removeItem("refreshToken");
    if (refreshToken) {
      try {
        await fetch(`${API}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        // Sesi lokal sudah dihapus; kegagalan revoke tidak menahan logout.
      }
    }
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-background relative">
      <BatikBackground />
      <div className="flex min-h-screen relative">
        <aside className="w-72 p-4">
          <div className="glass-panel h-full flex flex-col">
            <div className="px-4 py-4">
              <div className="font-display text-lg font-bold tracking-tight text-primary">ASIK Control Plane</div>
              <div className="text-xs text-text-low">License & Monitoring</div>
            </div>
            <nav className="flex-1 px-2 space-y-1">
              {nav.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center px-3 py-2 rounded-md text-sm transition ${active ? "bg-primary-light text-primary font-semibold" : "text-text-high hover:bg-surface-muted"}`}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-2">
              <button onClick={logout} className="w-full glass-btn text-left text-danger">Logout</button>
            </div>
          </div>
        </aside>
        <main className="flex-1 p-6">
          <div className="max-w-7xl mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}