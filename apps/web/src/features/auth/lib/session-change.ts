import type { Nullable } from "@app/shared";

const SESSION_CHANGE_KEY = "book-nest:session-change";

export function readSessionChange(): Nullable<string> {
  try {
    return window.localStorage.getItem(SESSION_CHANGE_KEY);
  } catch {
    return null;
  }
}

export function recordSessionChange(): void {
  try {
    window.localStorage.setItem(SESSION_CHANGE_KEY, crypto.randomUUID());
  } catch {
    return;
  }
}
