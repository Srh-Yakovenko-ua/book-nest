import { OwnedCharacterRelationshipsQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class OwnedCharacterRelationshipsQueryDto extends createZodDto(
  OwnedCharacterRelationshipsQuerySchema,
) {}
