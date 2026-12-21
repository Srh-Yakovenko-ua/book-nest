"use client";

import type { Mutation, MutationCache, QueryClient } from "@tanstack/react-query";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { SessionSupersededError } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";

import { authKeys } from "../api/auth-keys";
import { useAuthStore } from "../model/auth-store";

export function useClearPreviousUserState() {
  const queryClient = useQueryClient();

  useEffect(() => {
    return useAuthStore.subscribe((state, previous) => {
      if (state.generation === previous.generation) return;
      clearRecoveryFeedback();
      toast.dismiss();
      retireMutations(queryClient);
      queryClient.getQueryCache().clear();
    });
  }, [queryClient]);
}

function rejectPausedMutation({
  mutation,
  mutationCache,
}: {
  mutation: Mutation;
  mutationCache: MutationCache;
}) {
  mutationCache.add(mutation);
  mutation.continue().catch(() => undefined);
}

function rejectSuperseded(): never {
  throw new SessionSupersededError();
}

function retireMutation(mutation: Mutation) {
  mutation.setOptions({
    mutationFn: async () => rejectSuperseded(),
    onSettled: (_data, error) => {
      if (error === null) rejectSuperseded();
    },
    onSuccess: rejectSuperseded,
  });
}

function retireMutations(queryClient: QueryClient) {
  const mutationCache = queryClient.getMutationCache();
  for (const mutation of mutationCache.getAll()) {
    const { isPaused, status } = mutation.state;
    const changesSession = mutation.options.mutationKey === authKeys.sessionChange;
    const isFinishing = changesSession && !isPaused;
    mutationCache.remove(mutation);
    if (isFinishing || status !== "pending") continue;
    retireMutation(mutation);
    if (isPaused) rejectPausedMutation({ mutation, mutationCache });
  }
}
