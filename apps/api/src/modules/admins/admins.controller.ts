import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { AdminsService } from "./admins.service";
import { CreateAdminDto } from "./dto/create-admin.dto";
import { SetAdminRoleDto } from "./dto/set-admin-role.dto";
import { ResetAdminPasswordDto } from "./dto/reset-admin-password.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

// Manajemen akun admin. Daftar isi admin adalah data sensitif, jadi seluruh
// endpoint dikunci ke SUPER_ADMIN (termasuk baca). Pembuatan akun admin TIDAK
// lagi lewat /auth/register kecuali ADMIN_SELF_REGISTER=true.
@Controller("admins")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("SUPER_ADMIN")
export class AdminsController {
  constructor(private service: AdminsService) {}

  @Get()
  findAll(
    @Query("role") role?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.service.findAll({
      role,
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
  create(@Body() dto: CreateAdminDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip);
  }

  @Put(":id/role")
  setRole(@Param("id") id: string, @Body() dto: SetAdminRoleDto, @Req() req: any) {
    return this.service.setRole(id, dto, req.user.id, req.ip);
  }

  @Post(":id/deactivate")
  deactivate(@Param("id") id: string, @Req() req: any) {
    return this.service.setActive(id, false, { id: req.user.id, role: req.user.role }, req.ip);
  }

  @Post(":id/activate")
  activate(@Param("id") id: string, @Req() req: any) {
    return this.service.setActive(id, true, { id: req.user.id, role: req.user.role }, req.ip);
  }

  @Post(":id/reset-password")
  resetPassword(@Param("id") id: string, @Body() dto: ResetAdminPasswordDto, @Req() req: any) {
    return this.service.resetPassword(id, dto, req.user.id, req.ip);
  }
}
