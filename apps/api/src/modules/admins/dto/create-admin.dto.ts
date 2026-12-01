import { IsEmail, IsIn, IsOptional, IsString, Matches, MinLength } from "class-validator";
import { ROLES, AdminRole } from "./roles";

export class CreateAdminDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  name: string;

  // Kebijakan password admin mengikuti seed: minimal 12 karakter, huruf + angka.
  @IsString()
  @MinLength(12, { message: "password minimal 12 karakter" })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: "password harus memuat huruf dan angka" })
  password: string;

  @IsOptional()
  @IsIn(ROLES as unknown as string[])
  role?: AdminRole;
}
