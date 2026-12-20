import { UnlinkBookCharacterQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class UnlinkBookCharacterQueryDto extends createZodDto(UnlinkBookCharacterQuerySchema) {}
