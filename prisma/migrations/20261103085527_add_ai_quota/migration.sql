-- CreateTable
CREATE TABLE "AiQuota" (
    "id" TEXT NOT NULL,
    "licenseId" TEXT NOT NULL,
    "limit" INTEGER NOT NULL DEFAULT 3,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiQuota_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiQuota_licenseId_key" ON "AiQuota"("licenseId");

-- AddForeignKey
ALTER TABLE "AiQuota" ADD CONSTRAINT "AiQuota_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
