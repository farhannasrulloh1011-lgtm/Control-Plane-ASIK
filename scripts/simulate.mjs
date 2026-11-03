try {
  process.loadEnvFile?.(".env");
} catch {
  // .env opsional
}

const BASE = process.env.API_BASE_URL || "http://localhost:4000";
const EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@asik.id";
const PASSWORD = process.env.SEED_ADMIN_PASSWORD;

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, opts);
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  console.log(`${opts.method || "GET"} ${path} -> ${res.status}`, JSON.stringify(body).slice(0, 300));
  return { res, body };
}

async function main() {
  if (!PASSWORD) {
    console.error("SEED_ADMIN_PASSWORD belum di-set. Isi di .env (password super admin) lalu jalankan ulang.");
    process.exit(1);
  }

  // 1. login
  const { body: login } = await req("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const token = login.accessToken;
  const auth = { Authorization: `Bearer ${token}` };

  // 2. create or reuse school
  const { body: list } = await req("/schools", { headers: { ...auth } });
  let school = list?.items?.[0];
  if (!school) {
    const { body: s } = await req("/schools", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ name: "SD Contoh", npsn: "12345678", address: "Jl. Test" }),
    });
    school = s;
  } else {
    console.log("Using existing school: " + (school.name || school.id));
  }

  // 3. create license
  const start = new Date().toISOString();
  const end = new Date(Date.now() + 30 * 86400000).toISOString();
  const { body: lic } = await req("/licenses", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({
      schoolId: school.id,
      plan: "basic",
      startDate: start,
      endDate: end,
      maxDevices: 1,
      priceMonthly: 100000,
    }),
  });

  // 4. activate device
  const fp = "fp-sim-001";
  const { body: act } = await req("/device/activate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-License-Code": lic.code,
      "X-App-Version": "1.0.0",
    },
    body: JSON.stringify({ fingerprint: fp, appVersion: "1.0.0", hostname: "pc-sim" }),
  });

  // 5. heartbeat
  await req("/device/heartbeat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-License-Code": lic.code,
      "X-Device-Fingerprint": fp,
      "X-App-Version": "1.0.0",
    },
    body: JSON.stringify({ appVersion: "1.0.0", status: "ok" }),
  });

  // 6. suspend
  await req(`/licenses/${lic.id}/suspend`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({ reason: "simulasi suspend" }),
  });

  // 7. heartbeat after suspend
  await req("/device/heartbeat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-License-Code": lic.code,
      "X-Device-Fingerprint": fp,
      "X-App-Version": "1.0.0",
    },
    body: JSON.stringify({ appVersion: "1.0.0", status: "ok" }),
  });

  console.log("\nSimulasi selesai. licenseToken:", act.licenseToken?.slice(0, 20) + "...");
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});