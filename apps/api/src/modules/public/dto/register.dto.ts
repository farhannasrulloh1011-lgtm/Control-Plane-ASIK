import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

// Field wajib: nama sekolah, NPSN, nama operator, email. Alamat & no HP opsional.
export class PublicRegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  schoolName: string;

  @IsString()
  @Matches(/^\d{8}$/, { message: "NPSN harus 8 digit angka" })
  npsn: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  operatorName: string;

  @IsEmail()
  @MaxLength(160)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;
}
