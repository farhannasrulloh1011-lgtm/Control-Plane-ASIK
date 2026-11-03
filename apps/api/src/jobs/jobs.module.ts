import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { ExpiryJob } from "./expiry.job";
import { PrismaModule } from "../prisma/prisma.module";

@Module({
  imports: [PrismaModule, ScheduleModule.forRoot()],
  providers: [ExpiryJob],
})
export class JobsModule {}