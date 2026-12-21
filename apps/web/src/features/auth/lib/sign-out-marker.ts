import type { Nullable } from "@app/shared";

import { z } from "zod";

export type SignOutProgress = "finished" | "started";

const SIGN_OUT_MARKER = {
  schema: z.string().min(1),
  storageKey: "book-nest:sign-out-pending",
} as const;

let unstoredMarker: Nullable<string> = null;

export function clearSignOutMarker(): void {
  unstoredMarker = null;
  try {
    window.localStorage.removeItem(SIGN_OUT_MARKER.storageKey);
  } catch {
    return;
  }
}

export function placeSignOutMarker(): string {
  const marker = crypto.randomUUID();
  try {
    window.localStorage.setItem(SIGN_OUT_MARKER.storageKey, marker);
    unstoredMarker = null;
  } catch {
    unstoredMarker = marker;
  }
  return marker;
}

export function readSignOutMarker(): Nullable<string> {
  if (unstoredMarker !== null) return unstoredMarker;
  try {
    const stored = window.localStorage.getItem(SIGN_OUT_MARKER.storageKey);
    return SIGN_OUT_MARKER.schema.safeParse(stored).data ?? null;
  } catch {
    return null;
  }
}

export function watchSignOutMarker(onChange: (progress: SignOutProgress) => void): () => void {
  const reportMarkerChange = (event: StorageEvent) => {
    if (event.key !== SIGN_OUT_MARKER.storageKey) return;
    if (event.newValue === null) {
      onChange("finished");
      return;
    }
    if (readSignOutMarker() !== null) onChange("started");
  };

  window.addEventListener("storage", reportMarkerChange);
  return () => window.removeEventListener("storage", reportMarkerChange);
}
