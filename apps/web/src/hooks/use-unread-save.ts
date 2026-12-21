"use client";

import type { Mutation, MutationKey } from "@tanstack/react-query";

import { partialMatchKey, useMutationState } from "@tanstack/react-query";
import { useEffect } from "react";

import { dismissSuccessMessages } from "@/lib/recovery-feedback";

export type ReadOutcome = { dataUpdatedAt: number; isRefetchError: boolean };

export function useUnreadSave({
  isOwnSave = () => true,
  mutationKeys,
  read,
}: {
  isOwnSave?: (mutation: Mutation) => boolean;
  mutationKeys: readonly MutationKey[];
  read: ReadOutcome;
}): boolean {
  const savedAt = useMutationState({
    filters: {
      predicate: (mutation) => isWrittenUnder(mutation, mutationKeys) && isOwnSave(mutation),
      status: "success",
    },
    select: ({ state }) => state.submittedAt,
  });
  const lastSavedAt = Math.max(0, ...savedAt);
  const hasUnreadSave = read.isRefetchError && lastSavedAt > read.dataUpdatedAt;

  useEffect(() => {
    if (hasUnreadSave) dismissSuccessMessages();
  }, [hasUnreadSave, lastSavedAt]);

  return hasUnreadSave;
}

function isWrittenUnder({ options }: Mutation, mutationKeys: readonly MutationKey[]): boolean {
  const { mutationKey } = options;
  if (mutationKey === undefined) return false;
  return mutationKeys.some((key) => partialMatchKey(mutationKey, key));
}
