import type { TagCatalogListItem, TagQuickFilter } from "@app/shared";

import { TAG_QUICK_FILTER_DEFAULT } from "@app/shared";

import type {
  ContentActivity,
  ContentQuerySource,
  EmptyReason,
  ResolvedContentState,
} from "@/lib/content-state";

import { assertNever } from "@/lib/assert-never";
import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";

export type TagsCatalogSnapshot = ContentQuerySource & {
  data: undefined | { pages: { items: TagCatalogListItem[]; totalCount: number }[] };
};

export type TagsCatalogView =
  | { activity: ContentActivity; items: TagCatalogListItem[]; kind: "list" }
  | { kind: "empty"; variant: TagsEmptyVariant }
  | { kind: "error" }
  | { kind: "loading" };

export type TagsCriteria = {
  filter: TagQuickFilter;
  hasAdvancedFilters: boolean;
  hasSearch: boolean;
};

export type TagsEmptyVariant =
  "all-used" | "combined" | "filters" | "first-use" | "neutral" | "search";

export type TagsGlobalCounts = {
  totalTagsCount: number;
  unusedCount: number;
};

export type TagsListState = {
  catalog: TagsCatalogView;
  content: ResolvedContentState;
};

type TagsListStateInput = {
  catalog: TagsCatalogSnapshot;
  criteria: TagsCriteria;
  globalCounts: TagsGlobalCounts | undefined;
};

export function tagsListState({
  catalog,
  criteria,
  globalCounts,
}: TagsListStateInput): TagsListState {
  const items = catalog.data?.pages.flatMap((page) => page.items) ?? [];
  const content = resolveContentState({
    base: countEvidence(globalCounts?.totalTagsCount),
    criteria: {
      hasFilters: criteria.hasAdvancedFilters || criteria.filter !== TAG_QUICK_FILTER_DEFAULT,
      hasSearch: criteria.hasSearch,
    },
    loadedCount: catalog.data === undefined ? undefined : items.length,
    pageCount: catalog.data?.pages.length,
    request: toContentRequest(catalog),
  });

  return { catalog: catalogView({ content, criteria, globalCounts, items }), content };
}

function catalogView({
  content,
  criteria,
  globalCounts,
  items,
}: Omit<TagsListStateInput, "catalog"> & {
  content: ResolvedContentState;
  items: TagCatalogListItem[];
}): TagsCatalogView {
  const { activity, base } = content;

  switch (base.kind) {
    case "empty":
      return {
        kind: "empty",
        variant: emptyVariant({ criteria, globalCounts, reason: base.reason }),
      };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return { activity, items, kind: "list" };
    default:
      return assertNever(base);
  }
}

function emptyVariant({
  criteria,
  globalCounts,
  reason,
}: Omit<TagsListStateInput, "catalog"> & { reason: EmptyReason }): TagsEmptyVariant {
  switch (reason) {
    case "combined":
    case "neutral":
    case "search":
      return reason;
    case "contextual":
      return "neutral";
    case "filters":
      return isAllUsed({ criteria, globalCounts }) ? "all-used" : "filters";
    case "initial":
      return "first-use";
    default:
      return assertNever(reason);
  }
}

function isAllUsed({ criteria, globalCounts }: Omit<TagsListStateInput, "catalog">): boolean {
  return (
    criteria.filter === "unused" && !criteria.hasAdvancedFilters && globalCounts?.unusedCount === 0
  );
}
