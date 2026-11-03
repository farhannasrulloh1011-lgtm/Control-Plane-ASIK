import { Body, Controller, Headers, Ip, Post } from "@nestjs/common";
import { PaymentWebhooksService } from "./payment-webhooks.service";

@Controller("webhooks/payment")
export class PaymentWebhooksController {
  constructor(private service: PaymentWebhooksService) {}

  @Post("midtrans")
  midtrans(@Body() body: any, @Headers() headers: Record<string, any>, @Ip() ip: string) {
    return this.service.handle("midtrans", body, headers, ip);
  }

  @Post("xendit")
  xendit(@Body() body: any, @Headers() headers: Record<string, any>, @Ip() ip: string) {
    return this.service.handle("xendit", body, headers, ip);
  }
}
