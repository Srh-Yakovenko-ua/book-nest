import type { Nullable } from "@app/shared";

import type { SignOutProgress } from "./sign-out-marker";

import { useAuthStore } from "../model/auth-store";
import { readSessionChange } from "./session-change";
import { readSignOutMarker } from "./sign-out-marker";
import { singleFlightRefresh } from "./single-flight-refresh";

let changeSeenBeforeFreeze: Nullable<string> = null;

export function followSignOutInAnotherTab(progress: SignOutProgress): void {
  const { clearSession, setStatus, status, user } = useAuthStore.getState();
  if (progress === "started") {
    clearSession("sign-out-unconfirmed");
    return;
  }
  if (status === "sign-out-unconfirmed" || status === "signing-out") {
    setStatus("unauthenticated");
    return;
  }
  if (user !== null || status === "loading") clearSession();
}

export function recheckRestoredPage({ persisted }: PageTransitionEvent): void {
  if (!persisted) return;
  if (readSessionChange() !== changeSeenBeforeFreeze) useAuthStore.getState().clearSession();
  void restoreSession();
}

export function rememberFrozenSession({ persisted }: PageTransitionEvent): void {
  if (persisted) changeSeenBeforeFreeze = readSessionChange();
}

export async function restoreSession(): Promise<void> {
  const { clearSession, setStatus, status } = useAuthStore.getState();
  if (readSignOutMarker() !== null) {
    clearSession("sign-out-unconfirmed");
    return;
  }
  if (status !== "authenticated") setStatus("loading");
  await singleFlightRefresh().catch(() => undefined);
}
