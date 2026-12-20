import { BulkBookDeleteResultSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkBookDeleteResultDto extends createZodDto(BulkBookDeleteResultSchema) {}
