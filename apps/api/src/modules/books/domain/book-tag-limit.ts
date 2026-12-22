import { BOOK_TAGS_MAX } from "@app/shared";

type BookTagNames = {
  currentNames: ReadonlySet<string>;
  requestedNames: ReadonlySet<string>;
};

type BookTagsAddition =
  { kind: "add"; missingNames: string[] } | { kind: "already_set" } | { kind: "not_eligible" };

type BookTagsReplacement = "limit_exceeded" | "replace" | "unchanged";

export function resolveBookTagsAddition({
  currentNames,
  requestedNames,
}: BookTagNames): BookTagsAddition {
  const missingNames = [...requestedNames].filter((name) => !currentNames.has(name));
  if (missingNames.length === 0) {
    return { kind: "already_set" };
  }
  if (currentNames.size + missingNames.length > BOOK_TAGS_MAX) {
    return { kind: "not_eligible" };
  }
  return { kind: "add", missingNames };
}

export function resolveBookTagsReplacement({
  currentNames,
  requestedNames,
}: BookTagNames): BookTagsReplacement {
  const isSubsetOfCurrent = [...requestedNames].every((name) => currentNames.has(name));
  if (isSubsetOfCurrent && requestedNames.size === currentNames.size) {
    return "unchanged";
  }
  if (requestedNames.size <= BOOK_TAGS_MAX || isSubsetOfCurrent) {
    return "replace";
  }
  return "limit_exceeded";
}
