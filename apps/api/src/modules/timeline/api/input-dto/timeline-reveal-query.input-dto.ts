import { TimelineRevealQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class TimelineRevealQueryDto extends createZodDto(TimelineRevealQuerySchema) {}
