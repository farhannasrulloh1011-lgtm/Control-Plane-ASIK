"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import BatikBackground from "@/components/BatikBackground";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
// Tab "Daftar" disembunyikan kecuali diizinkan saat build. API tetap menolak
// POST /auth/register kalau ADMIN_SELF_REGISTER != true (sumber kebenaran: API).
const ALLOW_REGISTER = process.env.NEXT_PUBLIC_ALLOW_REGISTER === "true";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const showRegister = ALLOW_REGISTER && mode === "register";

  function saveSession(data: { accessToken: string; refreshToken?: string }) {
    localStorage.setItem("token", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken || "");
    router.push("/dashboard");
  }

  async function onSubmit(e: any) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (res.ok && data.mfaRequired) {
        setMfaToken(data.mfaToken || "");
        setPassword("");
        setMfaRequired(true);
        return;
      }
      if (res.ok && data.accessToken) {
        saveSession(data);
        return;
      }
      setErr(data.message || "Login gagal");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function onRegister(e: any) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (res.ok && data.accessToken) {
        saveSession(data);
        return;
      }
      setErr(Array.isArray(data.message) ? data.message.join(", ") : data.message || "Registrasi gagal");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function onMfa(e: any) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/mfa/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaToken, code }),
      });
      const data = await res.json();
      if (res.ok && data.accessToken) {
        saveSession(data);
        return;
      }
      setErr(data.message || "MFA gagal");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-background">
      <BatikBackground />
      <div className="relative w-full max-w-md px-4">
        <div className="glass-panel p-6 space-y-4">
          <div>
            <div className="font-display text-xl font-bold tracking-tight text-primary">ASIK Control Plane</div>
            <div className="text-sm text-text-low">
              {mfaRequired ? "Verifikasi dua langkah" : !showRegister ? "Masuk ke panel admin" : "Buat akun admin baru"}
            </div>
          </div>
          {!mfaRequired ? (
            <>
              {/* Tab Masuk / Daftar */}
              {ALLOW_REGISTER && (
              <div className="grid grid-cols-2 rounded-md bg-surface-muted p-1 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setErr("");
                    setMsg("");
                  }}
                  className={`rounded-md py-1.5 transition-all ${mode === "login" ? "bg-surface text-primary font-semibold shadow-sm" : "text-text-muted hover:text-text-high"}`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setErr("");
                    setMsg("");
                  }}
                  className={`rounded-md py-1.5 transition-all ${mode === "register" ? "bg-surface text-primary font-semibold shadow-sm" : "text-text-muted hover:text-text-high"}`}
                >
                  Daftar
                </button>
              </div>
              )}
              {!showRegister ? (
                <form onSubmit={onSubmit} className="space-y-3">
                  <input className="glass-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
                  <input className="glass-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
                  {err && <div className="text-danger text-sm">{err}</div>}
                  <button disabled={loading} className="w-full glass-btn-primary disabled:opacity-50">{loading ? "Memproses..." : "Login"}</button>
                </form>
              ) : (
                <form onSubmit={onRegister} className="space-y-3">
                  <input className="glass-input" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama lengkap" />
                  <input className="glass-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
                  <input className="glass-input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min. 8, huruf & angka)" />
                  {err && <div className="text-danger text-sm">{err}</div>}
                  <button disabled={loading} className="w-full glass-btn-primary disabled:opacity-50">{loading ? "Memproses..." : "Daftar"}</button>
                  <div className="text-xs text-text-low">Akun baru masuk dengan role <span className="text-text-high">SUPPORT</span>. Promosi role dilakukan SUPER_ADMIN.</div>
                </form>
              )}
            </>
          ) : (
            <form onSubmit={onMfa} className="space-y-3">
              <input className="glass-input" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode MFA (6 digit)" />
              {err && <div className="text-danger text-sm">{err}</div>}
              {msg && <div className="text-success text-sm">{msg}</div>}
              <button disabled={loading} className="w-full glass-btn-primary disabled:opacity-50">{loading ? "Memproses..." : "Verifikasi MFA"}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
