import { Module } from "@nestjs/common";
import { LicensesService } from "./licenses.service";
import { LicensesController } from "./licenses.controller";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [LicensesController],
  providers: [LicensesService],
  exports: [LicensesService],
})
export class LicensesModule {}