import type { TrashEntityType, TrashItemView } from "@app/shared";

import type { UiIconName } from "@/components/icons";

export const TRASH_ENTITY = {
  book: { icon: "book", namedFeedback: true },
  book_list: { icon: "list", namedFeedback: true },
  character: { icon: "user-round", namedFeedback: true },
  note: { icon: "note", namedFeedback: false },
  quote: { icon: "quote", namedFeedback: false },
  series: { icon: "book-copy", namedFeedback: true },
  timeline: { icon: "timeline", namedFeedback: true },
} as const satisfies Record<TrashEntityType, { icon: UiIconName; namedFeedback: boolean }>;

export function trashItemKey({ entityType, id }: Pick<TrashItemView, "entityType" | "id">) {
  return `${entityType}:${id}`;
}
