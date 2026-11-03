import { IsInt, Min } from "class-validator";

export class SetAiQuotaDto {
  @IsInt()
  @Min(0)
  limit: number;
}
