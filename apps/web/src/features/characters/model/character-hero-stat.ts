import type { Nullable } from "@app/shared";

export type HeroStatValue =
  { count: number; kind: "count" } | { kind: "error" } | { kind: "loading" };

export function heroStatValueOf({
  count,
  isError,
}: {
  count: Nullable<number>;
  isError: boolean;
}): HeroStatValue {
  if (count !== null) return { count, kind: "count" };
  return isError ? { kind: "error" } : { kind: "loading" };
}
