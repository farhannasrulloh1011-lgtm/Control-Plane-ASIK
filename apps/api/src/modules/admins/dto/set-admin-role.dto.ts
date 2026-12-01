import { IsIn } from "class-validator";
import { ROLES } from "./roles";

export class SetAdminRoleDto {
  @IsIn(ROLES as unknown as string[])
  role: (typeof ROLES)[number];
}
