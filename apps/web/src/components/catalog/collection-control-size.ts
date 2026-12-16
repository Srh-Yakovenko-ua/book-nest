export const COLLECTION_CONTROL_SIZE = {
  action: "size-11 rounded-lg sm:h-10 sm:w-24",
  filterTrigger: "size-11 rounded-lg sm:h-10 sm:w-24",
  height: "h-11 sm:h-10",
  quickChip: "h-11 rounded-full sm:h-8.5",
  quickChipWidths: ["w-20", "w-24", "w-16", "w-28"],
  results: "h-5 w-40 rounded-sm",
  search: "w-full rounded-md",
  sortTrigger: "rounded-lg",
  sortWidth: {
    auto: "min-w-0 grow basis-40 @toolbar/collection-toolbar:w-64 @toolbar/collection-toolbar:grow-0 @toolbar/collection-toolbar:basis-auto @6xl/collection-toolbar:w-80 group-data-[variant=detail]/collection-toolbar:@toolbar/collection-toolbar:w-52 group-data-[variant=detail]/collection-toolbar:@toolbar-detail/collection-toolbar:w-64",
    compact: "w-52 min-w-0",
    fluid: "min-w-0 grow basis-40",
    standard: "w-64 min-w-0",
    wide: "w-80 min-w-0",
  },
  view: "w-23.5 rounded-full sm:w-21.5 @toolbar-wide/collection-toolbar:w-44 group-data-[variant=detail]/collection-toolbar:@toolbar-detail/collection-toolbar:w-44",
  viewLabel:
    "sr-only @toolbar-wide/collection-toolbar:not-sr-only group-data-[variant=detail]/collection-toolbar:@toolbar-detail/collection-toolbar:not-sr-only",
} as const;

export type CollectionSortWidth = keyof typeof COLLECTION_CONTROL_SIZE.sortWidth;
