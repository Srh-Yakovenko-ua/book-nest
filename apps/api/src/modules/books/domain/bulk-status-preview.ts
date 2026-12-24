import type {
  BulkOwnershipTarget,
  BulkStatusImpact,
  BulkStatusPreviewInput,
  BulkStatusPreviewItem,
  Nullable,
  ReadingStatus,
} from "@app/shared";

import { isClosedReadingStatus } from "@app/shared";
import { isEqual } from "date-fns";

import type {
  CreateReadingProgressData,
  ReadingChangePatch,
} from "../infrastructure/books.repository.js";
import type { BulkOwnershipSnapshot } from "./bulk-ownership-decision.js";
import type { ReadingCycleCommand, ReadingCycleSnapshot } from "./reading-cycle.js";

import { assertNever } from "../../../core/assert-never.js";
import { type BulkSkipReason, toBulkDetailCode } from "./bulk-action-result.js";
import { decideBulkOwnershipChange } from "./bulk-ownership-decision.js";
import { decideBulkReadingChange } from "./bulk-reading-decision.js";
import { planReadingCycleCommand, READING_CYCLE_STATE } from "./reading-cycle.js";

export type ReadingPreviewSnapshot = {
  activeCycle: Nullable<ReadingCycleSnapshot>;
  id: string;
  pagesCount: Nullable<number>;
  progress: Nullable<CreateReadingProgressData>;
  queuePosition: Nullable<number>;
  readingStatus: ReadingStatus;
};

type OwnershipPreviewInput = Extract<BulkStatusPreviewInput, { kind: "ownership" }>;

type ProgressValue = Nullable<Date | number | string>;

const PROGRESS_FIELDS = [
  "abandonedAt",
  "currentPage",
  "finishedAt",
  "impression",
  "lastProgressUpdateAt",
  "note",
  "pausedAt",
  "rating",
  "startedAt",
] as const satisfies readonly (keyof CreateReadingProgressData)[];

export function previewOwnershipChange({
  bookId,
  expectedSource,
  now,
  snapshot,
  target,
}: {
  bookId: string;
  expectedSource: OwnershipPreviewInput["expectedSource"];
  now: Date;
  snapshot: BulkOwnershipSnapshot | undefined;
  target: BulkOwnershipTarget;
}): BulkStatusPreviewItem {
  if (snapshot === undefined) {
    return { bookId, status: "unavailable" };
  }
  const decision = decideBulkOwnershipChange({ expectedSource, now, snapshot, target });
  if (decision.outcome === "skip") {
    return toSkippedPreviewItem({ bookId, reason: decision.reason });
  }
  return { bookId, impacts: [], status: "ready" };
}

export function previewReadingChange({
  bookId,
  date,
  snapshot,
  target,
}: {
  bookId: string;
  date: string;
  snapshot: ReadingPreviewSnapshot | undefined;
  target: ReadingStatus;
}): BulkStatusPreviewItem {
  if (snapshot === undefined) {
    return { bookId, status: "unavailable" };
  }
  const decision = decideBulkReadingChange({ date, snapshot, target });
  if (decision.outcome === "skip") {
    return toSkippedPreviewItem({ bookId, reason: decision.reason });
  }
  return {
    bookId,
    impacts: listReadingImpacts({ date, patch: decision.patch, snapshot, target }),
    status: "ready",
  };
}

function changesProgress({
  patch,
  progress,
}: {
  patch: ReadingChangePatch["progress"];
  progress: Nullable<CreateReadingProgressData>;
}): boolean {
  if (progress === null) {
    return Object.keys(patch).length > 0;
  }
  return PROGRESS_FIELDS.some((field) => {
    const next = patch[field];
    return next !== undefined && !isSameProgressValue({ current: progress[field], next });
  });
}

function isSameProgressValue({
  current,
  next,
}: {
  current: ProgressValue;
  next: ProgressValue;
}): boolean {
  if (current instanceof Date && next instanceof Date) {
    return isEqual(current, next);
  }
  return current === next;
}

function listCycleImpacts(command: ReadingCycleCommand): BulkStatusImpact[] {
  switch (command.kind) {
    case "edit_terminal":
    case "keep_active":
    case "noop":
      return [];
    case "finalize_active":
    case "repair_finalized":
      return command.state === READING_CYCLE_STATE.finished ? ["cycle", "goals"] : ["cycle"];
    case "start":
      return ["cycle"];
    default:
      return assertNever(command);
  }
}

function listReadingImpacts({
  date,
  patch,
  snapshot,
  target,
}: {
  date: string;
  patch: ReadingChangePatch;
  snapshot: ReadingPreviewSnapshot;
  target: ReadingStatus;
}): BulkStatusImpact[] {
  const command = planReadingCycleCommand({
    activeCycle: snapshot.activeCycle,
    currentStatus: snapshot.readingStatus,
    date,
    existingStartedAt: snapshot.progress?.startedAt ?? null,
    latestTerminalCycle: null,
    targetStatus: target,
  });

  const impacts = listCycleImpacts(command);
  if (changesProgress({ patch: patch.progress, progress: snapshot.progress })) {
    impacts.push("progress");
  }
  if (snapshot.queuePosition !== null && isClosedReadingStatus(target)) {
    impacts.push("queue");
  }
  return impacts;
}

function toSkippedPreviewItem({
  bookId,
  reason,
}: {
  bookId: string;
  reason: BulkSkipReason;
}): BulkStatusPreviewItem {
  return reason === "same-status"
    ? { bookId, status: "already" }
    : { bookId, detailCode: toBulkDetailCode(reason), status: "blocked" };
}
