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
  confirmedCount: Loadable<number>;
  hasRelationships: Loadable<boolean>;
  mode: CharactersViewMode;
  visibleCount: Loadable<number>;
};

export function resolveBookCharactersAvailability({
  authoringCount,
  confirmedCount,
  hasRelationships,
  mode,
  visibleCount,
}: AvailabilityInput): BookCharactersAvailability {
  return {
    canOpenMap: confirmedCount.kind === "ready" && hasMapContent(confirmedCount.value),
    content: toContent({ confirmedCount, hasRelationships, mode, visibleCount }),
    creation: toCreation(authoringCount),
    toolbar: toToolbar({ hasRelationships, visibleCount }),
  };
}

export function toConfirmedCount({
  count,
  isPlaceholderData,
  isRefetchError,
}: {
  count: Loadable<number>;
  isPlaceholderData: boolean;
  isRefetchError: boolean;
}): Loadable<number> {
  if (isPlaceholderData) return { kind: "pending" };
  if (isRefetchError) return { kind: "error" };
  return count;
}

function hasMapContent(count: number): boolean {
  return count > 0;
}

function isEnoughForPair(count: number): boolean {
  return count >= RELATIONSHIP_PARTICIPANTS_MIN;
}

function toContent({
  confirmedCount,
  hasRelationships,
  mode,
  visibleCount,
}: Omit<AvailabilityInput, "authoringCount">): BookCharactersContent {
  switch (mode) {
    case "graph":
      return toGraphContent(confirmedCount);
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

function toGraphContent(confirmedCount: Loadable<number>): BookCharactersContent {
  if (confirmedCount.kind !== "ready") return toUnreadyState(confirmedCount.kind);
  return hasMapContent(confirmedCount.value) ? "openGraph" : "list";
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
