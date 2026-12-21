"use client";

import { type ReactNode, useEffect } from "react";

import { registerAuthBridge } from "@/lib/auth-bridge";

import { useClearPreviousUserState } from "../hooks/use-clear-previous-user-state";
import {
  followSignOutInAnotherTab,
  recheckRestoredPage,
  rememberFrozenSession,
  restoreSession,
} from "../lib/restore-session";
import { watchSignOutMarker } from "../lib/sign-out-marker";
import { singleFlightRefresh } from "../lib/single-flight-refresh";
import { useAuthStore } from "../model/auth-store";

registerAuthBridge({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getGeneration: () => useAuthStore.getState().generation,
  getUserId: () => useAuthStore.getState().user?.id ?? null,
  refresh: singleFlightRefresh,
});

let bootstrapped = false;

export function SessionProvider({ children }: { children: ReactNode }) {
  useClearPreviousUserState();

  useEffect(() => {
    if (bootstrapped) return;
    bootstrapped = true;
    void restoreSession();
  }, []);

  useEffect(() => watchSignOutMarker(followSignOutInAnotherTab), []);

  useEffect(() => {
    window.addEventListener("pagehide", rememberFrozenSession);
    window.addEventListener("pageshow", recheckRestoredPage);
    return () => {
      window.removeEventListener("pagehide", rememberFrozenSession);
      window.removeEventListener("pageshow", recheckRestoredPage);
    };
  }, []);

  return children;
}

export function useSession() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);

  return { accessToken, status, user };
}
