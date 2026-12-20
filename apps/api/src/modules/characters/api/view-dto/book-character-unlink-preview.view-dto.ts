import { BookCharacterUnlinkPreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class BookCharacterUnlinkPreviewDto extends createZodDto(BookCharacterUnlinkPreviewSchema) {}
