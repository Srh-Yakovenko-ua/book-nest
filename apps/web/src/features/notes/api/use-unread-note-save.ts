import type { ReadOutcome } from "@/hooks/use-unread-save";

import { useUnreadSave } from "@/hooks/use-unread-save";

import { NOTE_WRITES } from "./notes-keys";

export function useUnreadNoteSave(read: ReadOutcome): boolean {
  return useUnreadSave({ mutationKeys: [NOTE_WRITES], read });
}
