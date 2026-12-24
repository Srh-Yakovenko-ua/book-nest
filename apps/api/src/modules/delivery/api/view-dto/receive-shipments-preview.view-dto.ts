import { ReceiveShipmentsPreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ReceiveShipmentsPreviewDto extends createZodDto(ReceiveShipmentsPreviewSchema) {}
