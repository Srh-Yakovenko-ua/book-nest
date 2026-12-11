import type { Nullable } from "@app/shared";

export function firstFocusable(
  candidates: readonly Nullable<HTMLElement>[],
): Nullable<HTMLElement> {
  return (
    candidates.find(
      (candidate): candidate is HTMLElement =>
        candidate !== null && candidate.isConnected && !candidate.matches(":disabled"),
    ) ?? null
  );
}
