import { IsObject, IsOptional, IsString, MaxLength } from "class-validator";

export class PushSyncDto {
  @IsObject()
  snapshot: Record<string, any>;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  checksum?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;
}
