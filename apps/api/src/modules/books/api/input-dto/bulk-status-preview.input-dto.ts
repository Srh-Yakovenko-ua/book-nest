import { BulkStatusPreviewInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export const BulkStatusPreviewInputDto = createZodDto(BulkStatusPreviewInputSchema);

Object.defineProperty(BulkStatusPreviewInputDto, "name", {
  value: "BulkStatusPreviewInputDto",
});
