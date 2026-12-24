import type { Nullable, ReadingStatus } from "@app/shared";

import { isInProgressReadingStatus } from "@app/shared";

import type { ReadingChangePatch } from "../infrastructure/books.repository.js";
import type { ReadingCycleSnapshot } from "./reading-cycle.js";
import type { ProtectedReadingValues } from "./reading-loss.js";

import { toNullableIsoDate } from "../../../core/iso-date.js";
import { endsBeforeStart, planReadingCycleCommand } from "./reading-cycle.js";
import { listReadingLosses } from "./reading-loss.js";
import { computeReadingStatusChange } from "./reading-status-transition.js";

export type BulkReadingDecision =
  | { outcome: "apply"; patch: ReadingChangePatch }
  | { outcome: "skip"; reason: BulkReadingSkipReason };

export type BulkReadingSkipReason =
  "ambiguous-cycle" | "cycle-not-started" | "protected-loss" | "same-status";

export type BulkReadingSnapshot = {
  activeCycle: Nullable<ReadingCycleSnapshot>;
  pagesCount: Nullable<number>;
  progress: Nullable<ProtectedReadingValues & { startedAt: Nullable<Date> }>;
  readingStatus: ReadingStatus;
};

const STATUSES_NEEDING_EXPLICIT_RESUME: ReadonlySet<ReadingStatus> = new Set([
  "dnf",
  "finished",
  "paused",
]);

export function decideBulkReadingChange({
  date,
  snapshot,
  target,
}: {
  date: string;
  snapshot: BulkReadingSnapshot;
  target: ReadingStatus;
}): BulkReadingDecision {
  const current = snapshot.readingStatus;
  if (current === target) {
    return { outcome: "skip", reason: "same-status" };
  }
  if (isInProgressReadingStatus(target) && STATUSES_NEEDING_EXPLICIT_RESUME.has(current)) {
    return { outcome: "skip", reason: "ambiguous-cycle" };
  }

  const patch = computeReadingStatusChange({
    currentStatus: current,
    date,
    existingStartedAt: snapshot.progress?.startedAt ?? null,
    hasExistingProgress: snapshot.progress !== null,
    pagesCount: snapshot.pagesCount,
    targetStatus: target,
  });

  const losses = listReadingLosses({ existing: snapshot.progress, patch, requested: {} });
  if (losses.length > 0) {
    return { outcome: "skip", reason: "protected-loss" };
  }
  if (closesCycleBeforeItStarts({ date, snapshot, target })) {
    return { outcome: "skip", reason: "cycle-not-started" };
  }

  return { outcome: "apply", patch };
}

function closesCycleBeforeItStarts({
  date,
  snapshot,
  target,
}: {
  date: string;
  snapshot: BulkReadingSnapshot;
  target: ReadingStatus;
}): boolean {
  const { activeCycle, progress, readingStatus } = snapshot;
  const command = planReadingCycleCommand({
    activeCycle,
    currentStatus: readingStatus,
    date,
    existingStartedAt: progress?.startedAt ?? null,
    latestTerminalCycle: null,
    targetStatus: target,
  });
  return (
    command.kind === "finalize_active" &&
    endsBeforeStart({
      endedOn: command.date,
      startedOn: toNullableIsoDate(activeCycle?.startedAt ?? null),
    })
  );
}
