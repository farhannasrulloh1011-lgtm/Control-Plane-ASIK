const { PrismaClient } = require("@prisma/client");
const argon2 = require("argon2");
const crypto = require("crypto");

const prisma = new PrismaClient();

const MIN_PASSWORD_LENGTH = 12;

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || "admin@asik.id";
  const provided = process.env.SEED_ADMIN_PASSWORD?.trim();

  if (provided && provided.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`SEED_ADMIN_PASSWORD minimal ${MIN_PASSWORD_LENGTH} karakter`);
  }

  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) {
    if (provided) {
      await prisma.admin.update({
        where: { email },
        data: { passwordHash: await argon2.hash(provided) },
      });
      console.log(`Password super admin ${email} disetel ulang dari SEED_ADMIN_PASSWORD.`);
      return;
    }
    console.log(`Super admin ${email} sudah ada.`);
    console.log("Set SEED_ADMIN_PASSWORD untuk menyetel ulang password-nya, atau hapus folder .pgdata untuk reset.");
    return;
  }

  const password = provided || crypto.randomBytes(12).toString("base64url");
  await prisma.admin.create({
    data: {
      email,
      passwordHash: await argon2.hash(password),
      name: "Super Admin",
      role: "SUPER_ADMIN",
      active: true,
    },
  });

  console.log(`Super admin dibuat: ${email}`);
  if (!provided) {
    console.log("Password sementara (catat sekarang, tidak ditampilkan lagi):");
    console.log(`  ${password}`);
  }
}

main()
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
