import { CharacterRelationshipGroupsQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class CharacterRelationshipGroupsQueryDto extends createZodDto(
  CharacterRelationshipGroupsQuerySchema,
) {}
