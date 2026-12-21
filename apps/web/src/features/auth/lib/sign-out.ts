import { logout } from "../api/session";
import { useAuthStore } from "../model/auth-store";
import { runWithAuthCookieLock } from "./auth-cookie-lock";
import { recordSessionChange } from "./session-change";
import { clearSignOutMarker, placeSignOutMarker, readSignOutMarker } from "./sign-out-marker";

export async function signOut(): Promise<void> {
  const { clearSession, setStatus, status } = useAuthStore.getState();
  const marker = placeSignOutMarker();
  recordSessionChange();
  const isLatestSignOut = () => readSignOutMarker() === marker;
  clearSession(status === "sign-out-unconfirmed" ? status : "signing-out");

  try {
    await runWithAuthCookieLock(async () => {
      if (isLatestSignOut()) await logout();
    });
  } catch (error) {
    if (isLatestSignOut()) setStatus("sign-out-unconfirmed");
    throw error;
  }

  if (!isLatestSignOut()) return;
  clearSignOutMarker();
  setStatus("unauthenticated");
}
