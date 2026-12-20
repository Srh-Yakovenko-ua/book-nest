import { ReturnBooksToListInputSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ReturnBooksToListInputDto extends createZodDto(ReturnBooksToListInputSchema) {}
