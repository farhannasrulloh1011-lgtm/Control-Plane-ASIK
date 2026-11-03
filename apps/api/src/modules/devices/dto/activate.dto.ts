import { IsOptional, IsString } from "class-validator";

export class ActivateDeviceDto {
  @IsString()
  fingerprint: string;

  @IsString()
  appVersion: string;

  @IsOptional()
  @IsString()
  hostname?: string;
}