import { Body, Controller, Get, Headers, Post } from "@nestjs/common";
import { AiQuotaService } from "./ai-quota.service";

@Controller("device/ai-quota")
export class AiQuotaController {
  constructor(private service: AiQuotaService) {}

  @Get()
  status(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
  ) {
    return this.service.status(code, fingerprint);
  }

  @Post("consume")
  consume(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
    @Body() _body: Record<string, any>,
  ) {
    return this.service.consume(code, fingerprint);
  }
}
