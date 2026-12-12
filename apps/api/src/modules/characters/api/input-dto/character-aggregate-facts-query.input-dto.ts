import { CharacterAggregateFactsQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class CharacterAggregateFactsQueryDto extends createZodDto(
  CharacterAggregateFactsQuerySchema,
) {}
