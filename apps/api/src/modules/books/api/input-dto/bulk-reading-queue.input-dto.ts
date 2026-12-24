import { BulkReadingQueueInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkReadingQueueInputDto extends createZodDto(BulkReadingQueueInputSchema) {}
