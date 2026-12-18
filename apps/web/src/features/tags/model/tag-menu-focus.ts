import type { Nullable } from "@app/shared";

export type TagMenuFocusReturn = {
  next: Nullable<string>;
  outcome: "deleted" | "kept";
  previous: Nullable<string>;
  tagId: string;
};

export function tagMenuFocusReturn({
  section,
  tagId,
}: {
  section: Nullable<HTMLElement>;
  tagId: string;
}): TagMenuFocusReturn {
  const ids = tagMenuTriggers(section).map((trigger) => trigger.dataset.tagMenuTrigger);
  const index = ids.indexOf(tagId);
  return {
    next: index === -1 ? null : (ids[index + 1] ?? null),
    outcome: "kept",
    previous: index <= 0 ? null : (ids[index - 1] ?? null),
    tagId,
  };
}

export function tagMenuFocusTarget({
  focusReturn,
  section,
}: {
  focusReturn: TagMenuFocusReturn;
  section: Nullable<HTMLElement>;
}): Nullable<HTMLElement> {
  const candidates =
    focusReturn.outcome === "deleted"
      ? [focusReturn.next, focusReturn.previous]
      : [focusReturn.tagId, focusReturn.next, focusReturn.previous];
  const triggers = tagMenuTriggers(section);
  for (const tagId of candidates) {
    const trigger = triggers.find((candidate) => candidate.dataset.tagMenuTrigger === tagId);
    if (trigger !== undefined) return trigger;
  }
  return null;
}

function tagMenuTriggers(section: Nullable<HTMLElement>): HTMLElement[] {
  if (section === null) return [];
  return Array.from(section.querySelectorAll<HTMLElement>("[data-tag-menu-trigger]"));
}
