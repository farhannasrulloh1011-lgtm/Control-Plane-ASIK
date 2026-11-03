import { IsEmail, IsString, Matches, MinLength } from "class-validator";

export class RegisterDto {
  @IsString()
  @MinLength(2)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  // Minimal 1 huruf dan 1 angka.
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: "password must contain letters and digits" })
  password: string;
}
