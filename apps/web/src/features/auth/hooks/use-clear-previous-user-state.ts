"use client";

import type { QueryClient } from "@tanstack/react-query";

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
      silencePendingMutations(queryClient);
      queryClient.clear();
    });
  }, [queryClient]);
}

function neverSettle(): Promise<never> {
  return new Promise(() => undefined);
}

function silencePendingMutations(queryClient: QueryClient) {
  const pendingMutations = queryClient.getMutationCache().findAll({ status: "pending" });
  for (const mutation of pendingMutations) {
    if (mutation.options.mutationKey === authKeys.sessionChange) continue;
    mutation.setOptions({
      mutationFn: () => Promise.reject(new SessionSupersededError()),
      onError: neverSettle,
      onSettled: neverSettle,
      onSuccess: neverSettle,
    });
  }
}
