import { Body, Controller, Ip, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { PublicRegisterService } from "./public.service";
import { PublicRegisterDto } from "./dto/register.dto";

// Endpoint publik untuk registrasi dari aplikasi SPJ (tanpa JWT).
// Guard ThrottlerGuard sudah global; tambahan @Throttle memperketat rute ini.
@Controller("public")
export class PublicRegisterController {
  constructor(private service: PublicRegisterService) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@Body() dto: PublicRegisterDto, @Ip() ip: string) {
    return this.service.register(dto, ip);
  }
}
