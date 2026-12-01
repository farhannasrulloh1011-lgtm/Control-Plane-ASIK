import { equal, match, notEqual, rejects } from "node:assert/strict";
import { AdminsService } from "./admins.service";

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

// Prisma tiruan: cukup method yang dipakai AdminsService.
function stubPrisma(rows: any[] = []) {
  const log: any[] = [];
  return {
    log,
    admin: {
      findUnique: async ({ where, select }: any) =>
        rows.find((r) => (where.id ? r.id === where.id : r.email === where.email)) || null,
      findMany: async () => rows,
      count: async ({ where }: any) =>
        rows.filter((r) => (!where.role || r.role === where.role) && (!where.active || r.active === where.active) && (!where.id?.not || r.id !== where.id.not)).length,
      create: async ({ data }: any) => {
        log.push({ op: "admin.create", data });
        const row = { id: "a-new", active: true, mfaEnabled: false, ...data };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        log.push({ op: "admin.update", where, data });
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    auditLog: { create: async ({ data }: any) => void log.push({ op: "audit", data }) },
    refreshSession: { deleteMany: async ({ where }: any) => { log.push({ op: "session.deleteMany", where }); return { count: 2 }; } },
    $transaction: async (ops: any[]) => Promise.all(ops),
  } as any;
}

const SUPER = { id: "s1", email: "s1@asik.id", name: "S1", role: "SUPER_ADMIN", active: true };
const SUPER2 = { id: "s2", email: "s2@asik.id", name: "S2", role: "SUPER_ADMIN", active: true };
const SUPPORT = { id: "u1", email: "u1@asik.id", name: "U1", role: "SUPPORT", active: true };

async function main() {
  await test("create menolak email yang sudah ada", async () => {
    const svc = new AdminsService(stubPrisma([{ ...SUPER }]));
    await rejects(
      () => svc.create({ email: "s1@asik.id", name: "Baru", password: "rahasia12345" }, "s1"),
      (e: any) => e.message === "EMAIL_ALREADY_REGISTERED",
    );
  });

  await test("create menyimpan hash argon2, bukan password plaintext", async () => {
    const prisma = stubPrisma([]);
    const svc = new AdminsService(prisma);
    const admin: any = await svc.create({ email: "baru@asik.id", name: "Baru", password: "rahasia12345" }, "s1");
    match(admin.passwordHash, /^\$argon2/);
    equal(admin.passwordHash.includes("rahasia12345"), false);
    const audit = prisma.log.find((x) => x.op === "audit");
    equal(audit.data.entity, "Admin");
    equal(audit.data.action, "CREATE");
    equal(JSON.stringify(audit.data).includes("rahasia12345"), false);
  });

  await test("create default role SUPPORT", async () => {
    const prisma = stubPrisma([]);
    const svc = new AdminsService(prisma);
    const admin: any = await svc.create({ email: "support@asik.id", name: "Support", password: "rahasia12345" }, "s1");
    equal(admin.role, "SUPPORT");
  });

  await test("setRole menolak demosi SUPER_ADMIN terakhir", async () => {
    const svc = new AdminsService(stubPrisma([{ ...SUPER }]));
    await rejects(
      () => svc.setRole("s1", { role: "SUPPORT" as any }, "s1"),
      (e: any) => e.message === "LAST_SUPER_ADMIN",
    );
  });

  await test("setRole boleh saat SUPER_ADMIN lain masih ada", async () => {
    const prisma = stubPrisma([{ ...SUPER }, { ...SUPER2 }]);
    const svc = new AdminsService(prisma);
    const after = await svc.setRole("s1", { role: "FINANCE" as any }, "s2");
    equal(after.role, "FINANCE");
    equal(prisma.log.some((x) => x.op === "audit" && x.data.action === "ROLE_CHANGE"), true);
  });

  await test("setActive menolak nonaktifkan diri sendiri", async () => {
    const svc = new AdminsService(stubPrisma([{ ...SUPER }, { ...SUPER2 }]));
    await rejects(
      () => svc.setActive("s1", false, { id: "s1", role: "SUPER_ADMIN" }),
      (e: any) => e.message === "CANNOT_DEACTIVATE_SELF",
    );
  });

  await test("setActive(false) mencabut RefreshSession target", async () => {
    const prisma = stubPrisma([{ ...SUPER }, { ...SUPER2 }, { ...SUPPORT }]);
    const svc = new AdminsService(prisma);
    await svc.setActive("u1", false, { id: "s1", role: "SUPER_ADMIN" });
    equal(prisma.log.some((x) => x.op === "session.deleteMany" && x.where.adminId === "u1"), true);
    equal(prisma.log.some((x) => x.op === "audit" && x.data.action === "DEACTIVATE"), true);
  });

  await test("resetPassword mengganti hash dan melaporkan sesi dicabut", async () => {
    const prisma = stubPrisma([{ ...SUPER, passwordHash: "$argon2old" }, { ...SUPER2, passwordHash: "$argon2x" }]);
    const svc = new AdminsService(prisma);
    const result = await svc.resetPassword("s1", { password: "baru1234567" }, "s2");
    equal(result.sessionsRevoked, 2);
    equal(result.email, "s1@asik.id");
    const updated = prisma.log.find((x) => x.op === "admin.update");
    match(updated.data.passwordHash, /^\$argon2/);
    notEqual(updated.data.passwordHash, "$argon2old");
  });

  await test("findAll membatasi limit dan page", async () => {
    const prisma = stubPrisma([{ ...SUPER }, { ...SUPPORT }]);
    let seen: any = null;
    prisma.admin.findMany = async (args: any) => {
      seen = args;
      return [];
    };
    const svc = new AdminsService(prisma);
    const out = await svc.findAll({ page: 0, limit: 5000 });
    equal(out.page, 1);
    equal(seen.take, 200);
    equal(seen.skip, 0);
    equal(out.total, 2);
  });

  console.log("\nadmins.service: semua uji lulus");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
