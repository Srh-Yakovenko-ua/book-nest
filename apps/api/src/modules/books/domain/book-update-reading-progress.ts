import type { Nullable, ReadingLossField, ReadingStatus, UpdateBookInput } from "@app/shared";

import type {
  BlockUpsert,
  CreateReadingProgressData,
  UpdateReadingProgressData,
} from "../infrastructure/books.repository.js";
import type { ProtectedReadingValues } from "./reading-loss.js";

import {
  buildReadingProgressData,
  buildReadingProgressUpdateData,
  readingStatusUsesProgress,
} from "./book-blocks.js";
import { assertLossesConfirmed, listReadingLosses } from "./reading-loss.js";
import { computeReadingStatusChange } from "./reading-status-transition.js";

type LockedReadingSnapshot = {
  pagesCount: Nullable<number>;
  progress: Nullable<ProtectedReadingValues & { startedAt: Nullable<Date> }>;
  readingStatus: ReadingStatus;
};

type ReadingProgressBlock = BlockUpsert<CreateReadingProgressData, UpdateReadingProgressData>;

type RequestedReadingProgress = UpdateBookInput["readingProgress"];

const SKIP_READING_PROGRESS: ReadingProgressBlock = { skip: true };

export function resolveUpdateReadingProgressBlock({
  confirmedLosses,
  date,
  locked,
  readingProgress,
  targetStatus,
}: {
  confirmedLosses: readonly ReadingLossField[];
  date: string;
  locked: LockedReadingSnapshot;
  readingProgress: RequestedReadingProgress;
  targetStatus: ReadingStatus;
}): ReadingProgressBlock {
  if (targetStatus === locked.readingStatus) {
    return explicitReadingProgressBlock({ readingProgress, targetStatus });
  }

  const patch = computeReadingStatusChange({
    currentPage: readingProgress?.currentPage ?? undefined,
    currentStatus: locked.readingStatus,
    date,
    existingStartedAt: locked.progress?.startedAt ?? null,
    hasExistingProgress: locked.progress !== null,
    impression: readingProgress?.impression,
    note: readingProgress?.note,
    pagesCount: locked.pagesCount,
    rating: readingProgress?.rating,
    resetProgress: false,
    targetStatus,
  });

  assertLossesConfirmed({
    confirmed: confirmedLosses,
    losses: listReadingLosses({
      existing: locked.progress,
      patch,
      requested: readingProgress ?? {},
    }),
  });

  if (readingStatusUsesProgress(targetStatus)) {
    return explicitReadingProgressBlock({ readingProgress, targetStatus });
  }

  return transitionReadingProgressBlock(patch.progress);
}

function explicitReadingProgressBlock({
  readingProgress,
  targetStatus,
}: {
  readingProgress: RequestedReadingProgress;
  targetStatus: ReadingStatus;
}): ReadingProgressBlock {
  if (readingProgress === undefined || !readingStatusUsesProgress(targetStatus)) {
    return SKIP_READING_PROGRESS;
  }
  return {
    create: buildReadingProgressData(readingProgress),
    update: buildReadingProgressUpdateData(readingProgress),
  };
}

function transitionReadingProgressBlock(progress: UpdateReadingProgressData): ReadingProgressBlock {
  if (Object.keys(progress).length === 0) {
    return SKIP_READING_PROGRESS;
  }
  return {
    create: { ...buildReadingProgressData({}), ...progress },
    update: progress,
  };
}
