import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { DevicesService } from "./devices.service";
import { DevicesController } from "./devices.controller";
import { AdminDevicesController } from "./admin-devices.controller";
import { PrismaModule } from "../../prisma/prisma.module";
import { env } from "../../config/env";

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: env.JWT_LICENSE_SECRET }),
  ],
  controllers: [DevicesController, AdminDevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}