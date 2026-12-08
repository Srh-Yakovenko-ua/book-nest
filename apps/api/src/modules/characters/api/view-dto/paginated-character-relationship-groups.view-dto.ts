import { PaginatedCharacterRelationshipGroupsViewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class PaginatedCharacterRelationshipGroupsViewDto extends createZodDto(
  PaginatedCharacterRelationshipGroupsViewSchema,
) {}
