import { PaginatedOwnedCharacterRelationshipsViewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class PaginatedOwnedCharacterRelationshipsViewDto extends createZodDto(
  PaginatedOwnedCharacterRelationshipsViewSchema,
) {}
