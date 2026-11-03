import { IsInt, IsOptional, IsString, Min } from "class-validator";

export class CreateLicenseDto {
  @IsString()
  schoolId: string;

  @IsString()
  plan: string;

  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxDevices?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  graceDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceMonthly?: number;
}