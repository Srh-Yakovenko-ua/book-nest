import type { Nullable } from "@app/shared";

import type { ReadingIntent } from "./book-reading-action";
import type { QueueSetting } from "./queue-priority";
import type { QueueRemovalTarget } from "./use-remove-from-queue-with-undo";

export type BookDialogRequest = {
  action: PendingBookAction;
  opener: Nullable<HTMLElement>;
};

export type LibraryActions = {
  isBookPending: (bookId: string) => boolean;
  onEdit: (bookId: string) => void;
  onRemoveFromQueue: (target: QueueRemovalTarget) => Promise<boolean>;
  onToggleFavorite: (input: { id: string; isFavorite: boolean }) => void;
};

export type PendingBookAction =
  | { intent: ReadingIntent; target: SingleTarget; type: "reading" }
  | { settingsLoss: readonly QueueSetting[]; target: SingleTarget; type: "queueRemoval" }
  | { target: SingleTarget; type: "queue" }
  | { target: SingleTarget; type: TargetedBookActionType };

export type SingleTarget = {
  bookId: string;
  kind: "single";
  origin: BookActionOrigin;
  title: string;
};

export type TargetedBookActionType = "delete" | "list" | "ownership";

type BookActionOrigin =
  | { bookId: string; kind: "queue-item" }
  | { kind: "catalog" | "details" | "favorite" | "home" }
  | { kind: "list"; listId: string }
  | { kind: "series"; seriesId: string };
