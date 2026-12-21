import type { AuthResultView } from "@app/shared";

import { AuthResultViewSchema } from "@app/shared";

import { assertCurrentSession, captureSession } from "@/lib/auth-bridge";

import { useAuthStore } from "../model/auth-store";
import { runWithAuthCookieLock } from "./auth-cookie-lock";
import { recordSessionChange } from "./session-change";
import { clearSignOutMarker } from "./sign-out-marker";

export async function openSession(requestSession: () => Promise<unknown>): Promise<AuthResultView> {
  const scope = captureSession();

  return runWithAuthCookieLock(async () => {
    assertCurrentSession(scope);
    const result = AuthResultViewSchema.parse(await requestSession());
    assertCurrentSession(scope);
    clearSignOutMarker();
    recordSessionChange();
    useAuthStore.getState().setSession(result.accessToken, result.user);
    return result;
  });
}
