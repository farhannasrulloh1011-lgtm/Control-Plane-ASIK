import { Module } from "@nestjs/common";
import { PaymentWebhooksService } from "./payment-webhooks.service";
import { PaymentWebhooksController } from "./payment-webhooks.controller";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [PaymentWebhooksController],
  providers: [PaymentWebhooksService],
})
export class PaymentWebhooksModule {}
