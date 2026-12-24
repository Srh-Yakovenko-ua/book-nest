import { BulkRestoreResultSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkRestoreResultDto extends createZodDto(BulkRestoreResultSchema) {}
