import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuditService } from "./audit.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("audit")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("SUPER_ADMIN")
export class AuditController {
  constructor(private service: AuditService) {}

  @Get()
  findAll(
    @Query("entity") entity?: string,
    @Query("entityId") entityId?: string,
    @Query("adminId") adminId?: string,
    @Query("action") action?: string,
    @Query("search") search?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ) {
    return this.service.findAll({
      entity,
      entityId,
      adminId,
      action,
      search,
      from,
      to,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
