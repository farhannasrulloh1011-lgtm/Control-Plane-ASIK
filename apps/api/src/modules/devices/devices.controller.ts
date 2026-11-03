import { Body, Controller, Headers, Post } from "@nestjs/common";
import { DevicesService } from "./devices.service";
import { ActivateDeviceDto } from "./dto/activate.dto";
import { HeartbeatDto } from "./dto/heartbeat.dto";
import { EventsDto } from "./dto/event.dto";

@Controller("device")
export class DevicesController {
  constructor(private service: DevicesService) {}

  @Post("activate")
  activate(
    @Headers("x-license-code") code: string,
    @Headers("x-app-version") appVersion: string,
    @Body() dto: ActivateDeviceDto,
  ) {
    return this.service.activate(code, dto.fingerprint, dto, dto.appVersion || appVersion);
  }

  @Post("heartbeat")
  heartbeat(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
    @Headers("x-app-version") appVersion: string,
    @Body() dto: HeartbeatDto,
  ) {
    return this.service.heartbeat(code, fingerprint, dto, dto.appVersion || appVersion);
  }

  @Post("events")
  events(
    @Headers("x-license-code") code: string,
    @Headers("x-device-fingerprint") fingerprint: string,
    @Body() dto: EventsDto,
  ) {
    return this.service.events(code, fingerprint, dto.events);
  }
}