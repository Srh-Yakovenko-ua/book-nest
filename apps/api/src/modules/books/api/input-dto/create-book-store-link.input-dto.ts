import { CreateBookStoreLinkRequestSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class CreateBookStoreLinkInputDto extends createZodDto(CreateBookStoreLinkRequestSchema) {}
