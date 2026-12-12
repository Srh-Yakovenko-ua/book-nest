import { assertNever } from "@/lib/assert-never";

import type { CharactersViewMode } from "./characters-view-mode";

export const RELATIONSHIP_PARTICIPANTS_MIN = 2;

export type BookCharactersAvailability = {
  canOpenMap: boolean;
  content: BookCharactersContent;
  creation: CreationAvailability;
  toolbar: ModesToolbar;
};

export type BookCharactersContent = "error" | "list" | "openGraph" | "pending" | "relationships";

export type CreationAvailability = "available" | "error" | "insufficient" | "pending";

export type Loadable<T> =
  { kind: "error" } | { kind: "pending" } | { kind: "ready"; value: T } | { kind: "retrying" };

export type ModesToolbar = "hidden" | "pending" | "visible";

type AvailabilityInput = {
  authoringCount: Loadable<number>;
  hasRelationships: Loadable<boolean>;
  mode: CharactersViewMode;
  visibleCount: Loadable<number>;
};

export function resolveBookCharactersAvailability({
  authoringCount,
  hasRelationships,
  mode,
  visibleCount,
}: AvailabilityInput): BookCharactersAvailability {
  return {
    canOpenMap: visibleCount.kind === "ready" && isEnoughForPair(visibleCount.value),
    content: toContent({ hasRelationships, mode, visibleCount }),
    creation: toCreation(authoringCount),
    toolbar: toToolbar({ hasRelationships, visibleCount }),
  };
}

function isEnoughForPair(count: number): boolean {
  return count >= RELATIONSHIP_PARTICIPANTS_MIN;
}

function toContent({
  hasRelationships,
  mode,
  visibleCount,
}: Omit<AvailabilityInput, "authoringCount">): BookCharactersContent {
  switch (mode) {
    case "graph":
      return toGraphContent(visibleCount);
    case "list":
      return "list";
    case "relationships":
      return toRelationshipsContent({ hasRelationships, visibleCount });
    default:
      return assertNever(mode);
  }
}

function toCreation(authoringCount: Loadable<number>): CreationAvailability {
  if (authoringCount.kind !== "ready") return toUnreadyState(authoringCount.kind);
  return isEnoughForPair(authoringCount.value) ? "available" : "insufficient";
}

function toGraphContent(visibleCount: Loadable<number>): BookCharactersContent {
  if (visibleCount.kind !== "ready") return toUnreadyState(visibleCount.kind);
  return isEnoughForPair(visibleCount.value) ? "openGraph" : "list";
}

function toRelationshipsContent({
  hasRelationships,
  visibleCount,
}: Pick<AvailabilityInput, "hasRelationships" | "visibleCount">): BookCharactersContent {
  if (visibleCount.kind !== "ready" || visibleCount.value > 0) return "relationships";
  if (hasRelationships.kind !== "ready") return toUnreadyState(hasRelationships.kind);
  return hasRelationships.value ? "relationships" : "list";
}

function toToolbar({
  hasRelationships,
  visibleCount,
}: Pick<AvailabilityInput, "hasRelationships" | "visibleCount">): ModesToolbar {
  if (visibleCount.kind === "pending") return "pending";
  if (visibleCount.kind === "error" || visibleCount.kind === "retrying") return "visible";
  if (visibleCount.value > 0) return "visible";
  return hasRelationships.kind === "ready" && hasRelationships.value ? "visible" : "hidden";
}

function toUnreadyState(
  kind: Exclude<Loadable<unknown>["kind"], "ready">,
): Extract<CreationAvailability, "error" | "pending"> {
  return kind === "retrying" ? "pending" : kind;
}
