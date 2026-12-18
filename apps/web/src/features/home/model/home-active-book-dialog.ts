import type { Nullable } from "@app/shared";

import type { ReadingFormIntent, ReadingIntent } from "@/features/books";

export type HomeActiveBookDialog =
  | { bookId: string; intent: ReadingFormIntent; kind: "status" }
  | { bookId: string; kind: "progress" }
  | { kind: "closed" };

export type HomeActiveBookOpening = "menu" | "none" | "primary";

export function homeActiveBookDialogTarget(dialog: HomeActiveBookDialog): Nullable<string> {
  return dialog.kind === "closed" ? null : dialog.bookId;
}

export function homeActiveBookOpening(dialog: HomeActiveBookDialog): HomeActiveBookOpening {
  switch (dialog.kind) {
    case "closed":
      return "none";
    case "progress":
      return "primary";
    case "status":
      return "menu";
  }
}

export function openHomeActiveBookDialog({
  action,
  bookId,
}: {
  action: ReadingIntent;
  bookId: string;
}): HomeActiveBookDialog {
  if (action === "progress") return { bookId, kind: "progress" };
  return { bookId, intent: action, kind: "status" };
}
