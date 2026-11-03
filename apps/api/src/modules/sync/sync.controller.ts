import { Body, Controller, Get, Headers, Ip, Post } from "@nestjs/common";
import { SyncService } from "./sync.service";
import { PushSyncDto } from "./dto/push-sync.dto";

@Controller("device/sync")
export class SyncController {
  constructor(private service: SyncService) {}

  @Post("push")
  push(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
    @Headers("x-app-version") appVersion: string,
    @Body() dto: PushSyncDto,
    @Ip() ip: string,
  ) {
    return this.service.push(code, fingerprint, dto, appVersion, ip);
  }

  @Get("pull")
  pull(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
  ) {
    return this.service.pull(code, fingerprint);
  }

  @Get("status")
  status(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
  ) {
    return this.service.status(code, fingerprint);
  }
}