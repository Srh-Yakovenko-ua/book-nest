import { ReturnBooksToListResultSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ReturnBooksToListResultDto extends createZodDto(ReturnBooksToListResultSchema) {}
