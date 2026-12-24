import { ReceiveShipmentsPreviewInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ReceiveShipmentsPreviewInputDto extends createZodDto(
  ReceiveShipmentsPreviewInputSchema,
) {}
