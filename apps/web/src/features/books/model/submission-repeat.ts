import type { Nullable } from "@app/shared";

import type { UnknownOutcomeState } from "@/components/unknown-outcome-notice";

export function isRepeatUnsafe(notice: Nullable<UnknownOutcomeState>): boolean {
  return notice?.kind === "unresolved" && notice.hasCheckFailed;
}
