import { BulkRestorePreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkRestorePreviewDto extends createZodDto(BulkRestorePreviewSchema) {}
