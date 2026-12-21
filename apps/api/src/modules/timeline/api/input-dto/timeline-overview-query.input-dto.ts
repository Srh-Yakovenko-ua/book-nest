import { TimelineOverviewQuerySchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class TimelineOverviewQueryDto extends createZodDto(TimelineOverviewQuerySchema) {}
