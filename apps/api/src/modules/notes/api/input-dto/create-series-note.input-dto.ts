import { CreateSeriesNoteInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class CreateSeriesNoteInputDto extends createZodDto(CreateSeriesNoteInputSchema) {}

export const CreateSeriesNoteRequestSchema = CreateSeriesNoteInputSchema.extend({
  characterIds: z.unknown().optional(),
});
