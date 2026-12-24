import { BulkRestorePreviewInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkRestorePreviewInputDto extends createZodDto(BulkRestorePreviewInputSchema) {}
