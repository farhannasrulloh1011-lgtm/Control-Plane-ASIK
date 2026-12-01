import { IsString, Matches, MinLength } from "class-validator";

export class ResetAdminPasswordDto {
  @IsString()
  @MinLength(12, { message: "password minimal 12 karakter" })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: "password harus memuat huruf dan angka" })
  password: string;
}
