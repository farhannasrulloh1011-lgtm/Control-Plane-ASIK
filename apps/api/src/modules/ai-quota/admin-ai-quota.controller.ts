import { Body, Controller, Get, Param, Patch, Req, UseGuards } from "@nestjs/common";
import { AiQuotaService } from "./ai-quota.service";
import { SetAiQuotaDto } from "./dto/set-ai-quota.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("licenses")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminAiQuotaController {
  constructor(private service: AiQuotaService) {}

  @Get(":id/ai-quota")
  get(@Param("id") id: string) {
    return this.service.adminGet(id);
  }

  @Patch(":id/ai-quota")
  @Roles("SUPER_ADMIN")
  set(@Param("id") id: string, @Body() dto: SetAiQuotaDto, @Req() req: any) {
    return this.service.adminSet(id, dto.limit, req.user.id, req.ip);
  }
}
