import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { PublicRegisterController } from "./public.controller";
import { PublicRegisterService } from "./public.service";

@Module({
  imports: [PrismaModule],
  controllers: [PublicRegisterController],
  providers: [PublicRegisterService],
})
export class PublicRegisterModule {}
