"use client";

import type { Mutation, MutationKey } from "@tanstack/react-query";

import { partialMatchKey, useMutationState } from "@tanstack/react-query";
import { useEffect } from "react";

import { dismissSavedToast } from "@/lib/recovery-feedback";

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
  const saves = useMutationState({
    filters: {
      predicate: (mutation) => isWrittenUnder(mutation, mutationKeys) && isOwnSave(mutation),
      status: "success",
    },
    select: (mutation) => mutation,
  });
  const { dataUpdatedAt, isRefetchError } = read;

  useEffect(() => {
    if (!isRefetchError) return;
    for (const { state } of saves) {
      if (state.submittedAt <= dataUpdatedAt) continue;
      dismissSavedToast(state.data);
      dismissSavedToast(state.variables);
    }
  }, [dataUpdatedAt, isRefetchError, saves]);

  return isRefetchError && saves.some(({ state }) => state.submittedAt > dataUpdatedAt);
}

function isWrittenUnder({ options }: Mutation, mutationKeys: readonly MutationKey[]): boolean {
  const { mutationKey } = options;
  if (mutationKey === undefined) return false;
  return mutationKeys.some((key) => partialMatchKey(mutationKey, key));
}
