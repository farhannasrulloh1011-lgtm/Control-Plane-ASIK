import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { InvoicesService } from "./invoices.service";
import { CreateInvoiceDto } from "./dto/create-invoice.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("invoices")
@UseGuards(JwtAuthGuard, RolesGuard)
export class InvoicesController {
  constructor(private service: InvoicesService) {}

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
  @Roles("SUPER_ADMIN", "FINANCE")
  create(@Body() dto: CreateInvoiceDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip);
  }

  @Post(":id/cancel")
  @Roles("SUPER_ADMIN", "FINANCE")
  cancel(@Param("id") id: string, @Req() req: any) {
    return this.service.cancel(id, req.user.id, req.ip);
  }
}
