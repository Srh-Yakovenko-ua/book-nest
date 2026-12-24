"use client";

import type { BulkStatusPreviewInput, Nullable } from "@app/shared";

import { useStatusPreview } from "../api/use-status-preview";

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
    isAllAlready: items.length > 0 && items.every(({ status }) => status === "already"),
    isReady: items.some(({ status }) => status === "ready"),
    preview,
  };
}
