import { BulkRestoreInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkRestoreInputDto extends createZodDto(BulkRestoreInputSchema) {}
