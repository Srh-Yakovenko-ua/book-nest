import { ReadingQueueRemovalViewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ReadingQueueRemovalViewDto extends createZodDto(ReadingQueueRemovalViewSchema) {}
