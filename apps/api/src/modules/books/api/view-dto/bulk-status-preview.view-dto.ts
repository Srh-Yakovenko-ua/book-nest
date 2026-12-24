import { BulkStatusPreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BulkStatusPreviewDto extends createZodDto(BulkStatusPreviewSchema) {}
