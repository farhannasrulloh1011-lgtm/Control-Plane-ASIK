import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { SchoolsService } from "./schools.service";
import { CreateSchoolDto } from "./dto/create-school.dto";
import { UpdateSchoolDto } from "./dto/update-school.dto";
import { BulkDeleteSchoolsDto } from "./dto/bulk-delete-schools.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("schools")
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolsController {
  constructor(private service: SchoolsService) {}

  @Get()
  findAll(
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    return this.service.findAll({
      search,
      status,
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
  create(@Body() dto: CreateSchoolDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip);
  }

  @Put(":id")
  @Roles("SUPER_ADMIN")
  update(@Param("id") id: string, @Body() dto: UpdateSchoolDto, @Req() req: any) {
    return this.service.update(id, dto, req.user.id, req.ip);
  }

  @Delete(":id")
  @Roles("SUPER_ADMIN")
  remove(@Param("id") id: string, @Req() req: any) {
    return this.service.remove(id, req.user.id, req.ip);
  }

  @Post("bulk-delete")
  @Roles("SUPER_ADMIN")
  removeMany(@Body() dto: BulkDeleteSchoolsDto, @Req() req: any) {
    return this.service.removeMany(dto?.ids ?? [], req.user.id, req.ip);
  }
}
