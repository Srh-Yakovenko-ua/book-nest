"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { cn } from "@/lib/utils";

export type CollectionToolbarVariant = "compact" | "detail" | "full";

type CollectionToolbarProps = {
  actions?: ReactNode;
  activeFilters?: ReactNode;
  className?: string;
  filters?: ReactNode;
  focusFallbackRef?: RefObject<Nullable<HTMLElement>>;
  quickFilters?: ReactNode;
  results?: ReactNode;
  search?: ReactNode;
  sort?: ReactNode;
  variant: CollectionToolbarVariant;
  view?: ReactNode;
};

const COLLECTION_TOOLBAR_CLASS = {
  control: "contents empty:hidden",
  controls:
    "flex min-w-0 grow flex-nowrap items-center gap-1.5 not-has-[>:not(:empty)]:hidden sm:gap-2.5 @max-toolbar-narrow/collection-toolbar:flex-wrap",
  primary:
    "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-3 not-has-[[data-toolbar-slot]:not(:empty)]:hidden sm:gap-x-3",
  root: "group/collection-toolbar @container/collection-toolbar flex w-full min-w-0 flex-col gap-3",
  row: "contents empty:hidden",
  search: "min-w-60 grow-999 basis-70 empty:hidden @max-toolbar-narrow/collection-toolbar:min-w-0",
  view: "ml-auto flex shrink-0 items-center empty:hidden",
} as const;

export function CollectionToolbar({
  actions,
  activeFilters,
  className,
  filters,
  focusFallbackRef,
  quickFilters,
  results,
  search,
  sort,
  variant,
  view,
}: CollectionToolbarProps) {
  const rootRef = useRefocusWhenRemoved<HTMLDivElement>(() => focusFallbackRef?.current?.focus());
  const hasControls =
    sort !== undefined || filters !== undefined || actions !== undefined || view !== undefined;

  return (
    <div
      className={cn(COLLECTION_TOOLBAR_CLASS.root, className)}
      data-slot="collection-toolbar"
      data-variant={variant}
      ref={rootRef}
    >
      {search !== undefined || hasControls ? (
        <div className={COLLECTION_TOOLBAR_CLASS.primary} data-slot="collection-toolbar-primary">
          {search === undefined ? null : (
            <div className={COLLECTION_TOOLBAR_CLASS.search} data-toolbar-slot="search">
              {search}
            </div>
          )}
          {hasControls ? (
            <div
              className={COLLECTION_TOOLBAR_CLASS.controls}
              data-slot="collection-toolbar-controls"
            >
              {sort === undefined ? null : (
                <div className={COLLECTION_TOOLBAR_CLASS.control} data-toolbar-slot="sort">
                  {sort}
                </div>
              )}
              {filters === undefined ? null : (
                <div className={COLLECTION_TOOLBAR_CLASS.control} data-toolbar-slot="filters">
                  {filters}
                </div>
              )}
              {actions === undefined ? null : (
                <div className={COLLECTION_TOOLBAR_CLASS.control} data-toolbar-slot="actions">
                  {actions}
                </div>
              )}
              {view === undefined ? null : (
                <div className={COLLECTION_TOOLBAR_CLASS.view} data-toolbar-slot="view">
                  {view}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      {quickFilters === undefined ? null : (
        <div className={COLLECTION_TOOLBAR_CLASS.row} data-toolbar-slot="quick-filters">
          {quickFilters}
        </div>
      )}
      {activeFilters === undefined ? null : (
        <div className={COLLECTION_TOOLBAR_CLASS.row} data-toolbar-slot="active-filters">
          {activeFilters}
        </div>
      )}
      {results === undefined ? null : (
        <div className={COLLECTION_TOOLBAR_CLASS.row} data-toolbar-slot="results">
          {results}
        </div>
      )}
    </div>
  );
}
