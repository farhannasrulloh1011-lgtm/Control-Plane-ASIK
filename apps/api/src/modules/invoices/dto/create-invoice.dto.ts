import { IsInt, IsISO8601, IsUUID, Min } from "class-validator";

export class CreateInvoiceDto {
  @IsUUID()
  licenseId: string;

  @IsInt()
  @Min(1)
  amount: number;

  @IsISO8601()
  dueDate: string;
}
