import type { Nullable } from "@app/shared";

import type { GuardableEvent, TimelineReader } from "./event-guard";
import type { TimelineReaderProgress } from "./timeline-projection";

import { isEventShown, NO_REVEAL_GRANTS } from "./event-guard";

export type TimelineEditorGuard = {
  bookId: string;
  progress: TimelineReaderProgress;
  reader: Nullable<TimelineReader>;
};

export function isEditorTargetShown({
  guard,
  revealedIds,
  target,
}: {
  guard: TimelineEditorGuard;
  revealedIds: ReadonlySet<string>;
  target: GuardableEvent;
}): boolean {
  if (target.bookId !== guard.bookId) return false;
  if (revealedIds.has(target.id)) return true;
  if (guard.reader === null) return false;
  return isEventShown({
    event: target,
    scope: { bookId: guard.bookId, grants: NO_REVEAL_GRANTS, reader: guard.reader },
  });
}
