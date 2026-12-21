import type { Nullable } from "@app/shared";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  assertCurrentSession,
  captureSession,
  isCurrentSession,
  SessionSupersededError,
} from "@/lib/auth-bridge";

import { refreshSession } from "../api/session";
import { useAuthStore } from "../model/auth-store";
import { runWithAuthCookieLock } from "./auth-cookie-lock";
import { readSignOutMarker } from "./sign-out-marker";

type RefreshFlight = { accessToken: Promise<string>; generation: number };

let refreshInFlight: Nullable<RefreshFlight> = null;

export function singleFlightRefresh(): Promise<string> {
  const { generation } = useAuthStore.getState();
  if (refreshInFlight?.generation === generation) return refreshInFlight.accessToken;

  const flight: RefreshFlight = {
    accessToken: performRefresh().finally(() => {
      if (refreshInFlight === flight) refreshInFlight = null;
    }),
    generation,
  };
  refreshInFlight = flight;
  return flight.accessToken;
}

async function performRefresh(): Promise<string> {
  const scope = captureSession();

  return runWithAuthCookieLock(async () => {
    assertCurrentSession(scope);
    if (readSignOutMarker() !== null) {
      useAuthStore.getState().clearSession("sign-out-unconfirmed");
      throw new SessionSupersededError();
    }

    const { accessToken, user } = await refreshSession().catch((error: unknown) => {
      if (isCurrentSession(scope)) settleFailedRefresh(error);
      throw error;
    });

    assertCurrentSession(scope);
    const { clearSession, renewSession } = useAuthStore.getState();
    if (!renewSession(accessToken, user)) {
      clearSession("expired");
      throw new SessionSupersededError();
    }
    return accessToken;
  });
}

function settleFailedRefresh(error: unknown): void {
  const { clearSession, setStatus, status, user } = useAuthStore.getState();
  const hasSession = user !== null;

  if (isApiErrorStatus(error, HTTP_STATUS.unauthorized)) {
    if (hasSession) clearSession("expired");
    else setStatus("unauthenticated");
    return;
  }

  if (hasSession || status === "loading") setStatus("recovering");
}
