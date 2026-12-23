import type { Nullable } from "@app/shared";
import type { z } from "zod";

export function canonicalText({
  schema,
  value,
}: {
  schema: z.ZodType<Nullable<string> | undefined>;
  value: string;
}): Nullable<string> {
  const text = value.trim() === "" ? null : value;
  const parsed = schema.safeParse(text);
  return parsed.success ? (parsed.data ?? null) : text;
}
