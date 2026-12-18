import type { Nullable, ReadingStatus } from "@app/shared";

import { isInProgressReadingStatus } from "@app/shared";

import type { ReadingChangePatch } from "../infrastructure/books.repository.js";
import type { ProtectedReadingValues } from "./reading-loss.js";

import { listReadingLosses } from "./reading-loss.js";
import { computeReadingStatusChange } from "./reading-status-transition.js";

export type BulkReadingDecision =
  | { outcome: "apply"; patch: ReadingChangePatch }
  | { outcome: "skip"; reason: BulkReadingSkipReason };

export type BulkReadingSkipReason = "ambiguous-cycle" | "protected-loss" | "same-status";

export type BulkReadingSnapshot = {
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

  return { outcome: "apply", patch };
}
