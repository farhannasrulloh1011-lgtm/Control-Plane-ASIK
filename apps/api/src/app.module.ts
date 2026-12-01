import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./modules/auth/auth.module";
import { PrismaModule } from "./prisma/prisma.module";
import { SchoolsModule } from "./modules/schools/schools.module";
import { LicensesModule } from "./modules/licenses/licenses.module";
import { DevicesModule } from "./modules/devices/devices.module";
import { JobsModule } from "./jobs/jobs.module";
import { SyncModule } from "./modules/sync/sync.module";
import { PublicRegisterModule } from "./modules/public/public.module";
import { AuditModule } from "./modules/audit/audit.module";
import { InvoicesModule } from "./modules/invoices/invoices.module";
import { PaymentWebhooksModule } from "./modules/webhooks/payment-webhooks.module";
import { MailModule } from "./mail/mail.module";
import { AiQuotaModule } from "./modules/ai-quota/ai-quota.module";
import { AdminsModule } from "./modules/admins/admins.module";

@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    SchoolsModule,
    LicensesModule,
    DevicesModule,
    JobsModule,
    SyncModule,
    PublicRegisterModule,
    AuditModule,
    InvoicesModule,
    PaymentWebhooksModule,
    MailModule,
    AiQuotaModule,
    AdminsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
