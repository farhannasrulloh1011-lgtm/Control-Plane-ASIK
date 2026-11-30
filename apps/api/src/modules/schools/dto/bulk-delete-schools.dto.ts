import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString } from "class-validator";

/** Body untuk POST /schools/bulk-delete (hanya SUPER_ADMIN). */
export class BulkDeleteSchoolsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids: string[];
}
