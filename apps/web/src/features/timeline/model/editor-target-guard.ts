import type { Nullable } from "@app/shared";

import type { GuardableEvent, TimelineReader } from "./event-guard";
import type { TimelineReaderProgress } from "./timeline-projection";

import { isEventShown } from "./event-guard";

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
  if (guard.reader === null) return target.bookId === guard.bookId && revealedIds.has(target.id);
  return isEventShown({
    event: target,
    scope: {
      bookId: guard.bookId,
      grants: { bulk: null, eventIds: revealedIds },
      reader: guard.reader,
    },
  });
}
