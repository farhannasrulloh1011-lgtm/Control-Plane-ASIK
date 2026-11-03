import { IsOptional, IsString } from "class-validator";

export class HeartbeatDto {
  @IsString()
  appVersion: string;

  @IsString()
  status: string;

  @IsOptional()
  @IsString()
  lastSync?: string;

  @IsOptional()
  @IsString()
  errorSummary?: string;
}