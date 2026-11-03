import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { LicensesService } from "./licenses.service";
import { CreateLicenseDto } from "./dto/create-license.dto";
import { SuspendLicenseDto } from "./dto/suspend-license.dto";
import { ExtendLicenseDto } from "./dto/extend-license.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("licenses")
@UseGuards(JwtAuthGuard, RolesGuard)
export class LicensesController {
  constructor(private service: LicensesService) {}

  @Get()
  findAll(
    @Query("status") status?: string,
    @Query("schoolId") schoolId?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.service.findAll({
      status,
      schoolId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @Roles("SUPER_ADMIN")
  create(@Body() dto: CreateLicenseDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip);
  }

  @Post(":id/suspend")
  @Roles("SUPER_ADMIN")
  suspend(@Param("id") id: string, @Body() dto: SuspendLicenseDto, @Req() req: any) {
    return this.service.suspend(id, dto, req.user.id, req.ip);
  }

  @Post(":id/reactivate")
  @Roles("SUPER_ADMIN")
  reactivate(@Param("id") id: string, @Req() req: any) {
    return this.service.reactivate(id, req.user.id, req.ip);
  }

  @Post(":id/extend")
  @Roles("SUPER_ADMIN", "FINANCE")
  extend(@Param("id") id: string, @Body() dto: ExtendLicenseDto, @Req() req: any) {
    return this.service.extend(id, dto, req.user.id, req.ip);
  }
}