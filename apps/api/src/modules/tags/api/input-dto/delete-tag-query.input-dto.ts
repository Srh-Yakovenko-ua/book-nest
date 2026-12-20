import { DeleteTagQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class DeleteTagQueryDto extends createZodDto(DeleteTagQuerySchema) {}
