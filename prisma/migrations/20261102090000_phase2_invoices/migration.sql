-- AuditLog: aktor bisa sistem (webhook/job) sehingga adminId opsional.
ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_adminId_fkey";
ALTER TABLE "AuditLog" ALTER COLUMN "adminId" DROP NOT NULL;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminId_fkey"
  FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Catat reminder yang sudah dikirim agar tidak dobel per hari.
CREATE TABLE "ReminderLog" (
  "id" TEXT NOT NULL,
  "licenseId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "sentOn" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReminderLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReminderLog_licenseId_kind_sentOn_key"
  ON "ReminderLog"("licenseId", "kind", "sentOn");
CREATE INDEX "ReminderLog_sentOn_idx" ON "ReminderLog"("sentOn");

ALTER TABLE "ReminderLog" ADD CONSTRAINT "ReminderLog_licenseId_fkey"
  FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE CASCADE ON UPDATE CASCADE;
