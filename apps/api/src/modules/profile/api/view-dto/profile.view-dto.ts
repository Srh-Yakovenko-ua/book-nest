import { ProfileViewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class ProfileViewDto extends createZodDto(ProfileViewSchema) {}
