import { PaginatedCharacterAggregateFactsSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class PaginatedCharacterAggregateFactsDto extends createZodDto(
  PaginatedCharacterAggregateFactsSchema,
) {}
