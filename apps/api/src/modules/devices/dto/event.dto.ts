import { IsArray, IsOptional, IsString } from "class-validator";

export class UsageEventItemDto {
  @IsString()
  type: string;

  @IsOptional()
  payload?: any;

  @IsString()
  occurredAt: string;
}

export class EventsDto {
  @IsArray()
  events: UsageEventItemDto[];
}