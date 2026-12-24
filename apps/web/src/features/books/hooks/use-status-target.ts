"use client";

import type { BulkStatusPreviewInput, Nullable } from "@app/shared";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";

import { useStatusPreview } from "../api/use-status-preview";
import { statusPreviewExclusions } from "../model/book-bulk-outcomes";

export type StatusTargetConfirmation<Target> = {
  excluded: readonly BulkItemResult[];
  target: Target;
};

export function useStatusTarget({
  input,
  isPaused,
}: {
  input: Nullable<BulkStatusPreviewInput>;
  isPaused: boolean;
}) {
  const preview = useStatusPreview({ input, isPaused });
  const isCurrent = input !== null && !preview.isFetching && preview.isSuccess;
  const items = isCurrent ? preview.data.items : [];

  return {
    excluded: statusPreviewExclusions(items),
    isAllAlready: items.length > 0 && items.every(({ status }) => status === "already"),
    isReady: items.some(({ status }) => status === "ready"),
    preview,
  };
}
