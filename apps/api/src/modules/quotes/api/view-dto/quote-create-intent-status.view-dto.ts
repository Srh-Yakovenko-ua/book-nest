import { QuoteCreateIntentStatusSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export const QuoteCreateIntentStatusDto = createZodDto(QuoteCreateIntentStatusSchema);

Object.defineProperty(QuoteCreateIntentStatusDto, "name", {
  value: "QuoteCreateIntentStatusDto",
});
