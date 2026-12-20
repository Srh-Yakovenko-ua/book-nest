import { BookDeletePreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BookDeletePreviewDto extends createZodDto(BookDeletePreviewSchema) {}
