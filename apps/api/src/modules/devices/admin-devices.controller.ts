import { Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { DevicesService } from "./devices.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("devices")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminDevicesController {
  constructor(private service: DevicesService) {}

  @Get()
  list(@Query("licenseId") licenseId?: string) {
    return this.service.adminList(licenseId);
  }

  @Post(":id/deactivate")
  @Roles("SUPER_ADMIN")
  deactivate(@Param("id") id: string, @Req() req: any) {
    return this.service.adminDeactivate(id, req.user.id, req.ip);
  }
}
