import { SocialLinkViewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class SocialLinkViewDto extends createZodDto(SocialLinkViewSchema) {}
