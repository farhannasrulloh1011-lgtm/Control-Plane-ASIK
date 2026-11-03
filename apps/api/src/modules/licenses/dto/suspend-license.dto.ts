import { IsString, MinLength } from "class-validator";

export class SuspendLicenseDto {
  @IsString()
  @MinLength(3)
  reason: string;
}