// Role harus tetap satu dengan enum Prisma (`enum Role` di prisma/schema.prisma).
export const ROLES = ["SUPER_ADMIN", "FINANCE", "SUPPORT", "AUDITOR"] as const;
export type AdminRole = (typeof ROLES)[number];
