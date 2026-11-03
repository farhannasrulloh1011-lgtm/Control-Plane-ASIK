import { Module } from "@nestjs/common";
import { AiQuotaService } from "./ai-quota.service";
import { AiQuotaController } from "./ai-quota.controller";
import { AdminAiQuotaController } from "./admin-ai-quota.controller";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [AiQuotaController, AdminAiQuotaController],
  providers: [AiQuotaService],
  exports: [AiQuotaService],
})
export class AiQuotaModule {}
