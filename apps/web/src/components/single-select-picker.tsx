"use client";

import type { Nullable } from "@app/shared";
import type { FocusEvent, ReactNode, Ref } from "react";

import { useEffect, useRef, useState } from "react";

import type { ContentRequest, ResolvedContentState } from "@/lib/content-state";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState } from "@/lib/content-state";
import { cn } from "@/lib/utils";

const SINGLE_SELECT_PICKER = {
  skeletonCount: 4,
} as const;

export type SingleSelectPickerLabels = {
  change: string;
  collapse: string;
  empty: string;
  loadError: string;
  loading: string;
  loadMoreError: string;
  noMatch?: string;
  results: string;
  resultsCount: (count: number) => string;
  retry: string;
  search: string;
};

type Identified = { id: string };

type PendingFocus = "change" | "search" | HTMLElement;

type PickerView = "list" | "value";

type ResultsView = "empty" | "error" | "loading" | "ready";

type SelectedValueSlots<TValue> = {
  action: ReactNode;
  detailsId: string;
  value: TValue;
};

type SingleSelectPickerProps<TOption extends Identified, TValue extends Identified> = {
  appliedSearch: string;
  describedBy?: string;
  id: string;
  invalid?: boolean;
  labelledBy: string;
  labels: SingleSelectPickerLabels;
  onChange: (option: TOption) => void;
  onSearchChange: (search: string) => void;
  ref?: Ref<HTMLInputElement>;
  renderOption: (option: TOption) => ReactNode;
  renderValue: (slots: SelectedValueSlots<TValue>) => ReactNode;
  required?: boolean;
  results: SingleSelectPickerResults<TOption>;
  search: string;
  staleResultsClassName: string;
  value: Nullable<TValue>;
};

type SingleSelectPickerResults<TOption> = {
  fetchNextPage: () => Promise<unknown>;
  items: TOption[] | undefined;
  pageCount: number | undefined;
  refetch: () => Promise<unknown>;
  request: ContentRequest;
};

export function SingleSelectPicker<TOption extends Identified, TValue extends Identified>({
  appliedSearch,
  describedBy,
  id,
  invalid = false,
  labelledBy,
  labels,
  onChange,
  onSearchChange,
  ref,
  renderOption,
  renderValue,
  required = false,
  results,
  search,
  staleResultsClassName,
  value,
}: SingleSelectPickerProps<TOption, TValue>) {
  const [view, setView] = useState<PickerView>(value === null ? "list" : "value");

  const changeButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const pendingFocusRef = useRef<Nullable<PendingFocus>>(null);
  const isPointerSelectionRef = useRef(false);

  const { fetchNextPage, items, pageCount, refetch, request } = results;
  const options = items ?? [];
  const selectedDetailsId = `${id}-selected`;
  const hasSearch = appliedSearch.trim() !== "";
  const emptyMessage = hasSearch ? (labels.noMatch ?? labels.empty) : labels.empty;
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch },
    loadedCount: items?.length,
    pageCount,
    request,
  });
  const { activity } = state;
  const resultsView = resultsViewOf(state);
  const isUpdatingCriteria = activity.update === "updating-criteria";

  function loadNextPage() {
    if (activity.canLoadMore) void fetchNextPage();
  }

  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: activity.pagination === "idle" && activity.canLoadMore,
    isFetchingNextPage: activity.pagination === "loading",
    itemCount: options.length,
    onLoadMore: loadNextPage,
  });

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (pending === null) return;
    pendingFocusRef.current = null;
    if (pending === "search") {
      searchInputRef.current?.focus();
      return;
    }
    if (pending instanceof HTMLElement && pending.isConnected) {
      pending.focus();
      return;
    }
    changeButtonRef.current?.focus();
  });

  function attachSearchInput(element: Nullable<HTMLInputElement>) {
    searchInputRef.current = element;
    if (typeof ref === "function") {
      ref(element);
      return;
    }
    if (ref === null || ref === undefined) return;
    ref.current = element;
  }

  function showSelected(focus: Nullable<PendingFocus>) {
    pendingFocusRef.current = focus;
    setView("value");
  }

  function select(option: TOption) {
    onChange(option);
    if (!isPointerSelectionRef.current) return;
    isPointerSelectionRef.current = false;
    showSelected("change");
  }

  function leavePicker(event: FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (value === null) return;
    showSelected(event.relatedTarget instanceof HTMLElement ? event.relatedTarget : "change");
  }

  if (value !== null && view === "value") {
    return (
      <div aria-labelledby={labelledBy} role="group">
        {renderValue({
          action: (
            <Button
              aria-describedby={selectedDetailsId}
              className="shrink-0"
              onClick={() => {
                pendingFocusRef.current = "search";
                setView("list");
              }}
              ref={changeButtonRef}
              size="sm"
              type="button"
              variant="ghost"
            >
              {labels.change}
            </Button>
          ),
          detailsId: selectedDetailsId,
          value,
        })}
      </div>
    );
  }

  return (
    <div
      aria-labelledby={labelledBy}
      className="flex flex-col gap-2"
      onBlur={leavePicker}
      role="group"
    >
      <div className="flex items-center gap-2">
        <Input
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-label={labels.search}
          autoComplete="off"
          className="h-10"
          id={id}
          isClearable
          onChange={(event) => onSearchChange(event.target.value)}
          onClear={() => onSearchChange("")}
          placeholder={labels.search}
          ref={attachSearchInput}
          value={search}
        />
        {value === null ? null : (
          <Button
            className="shrink-0"
            onClick={() => showSelected("change")}
            size="sm"
            type="button"
            variant="ghost"
          >
            {labels.collapse}
          </Button>
        )}
      </div>

      <p className="sr-only" role="status">
        {liveStatus({
          emptyMessage,
          isUpdatingCriteria,
          itemCount: options.length,
          labels,
          resultsView,
        })}
      </p>

      <div
        aria-busy={isUpdatingCriteria}
        className={cn(
          "max-h-64 overflow-y-auto rounded-lg border p-1 transition-colors",
          isUpdatingCriteria
            ? `border-dashed border-accent-border ${staleResultsClassName}`
            : "border-border",
        )}
        key={appliedSearch}
        onKeyDownCapture={() => {
          isPointerSelectionRef.current = false;
        }}
        onPointerDownCapture={() => {
          isPointerSelectionRef.current = true;
        }}
        onScroll={onScroll}
        ref={scrollRef}
      >
        {isUpdatingCriteria ? (
          <p className="py-2 text-center text-xs text-muted-foreground">{labels.loading}</p>
        ) : null}
        <SingleSelectResults
          emptyMessage={emptyMessage}
          idPrefix={id}
          items={options}
          labels={labels}
          onRetry={() => void refetch()}
          onSelect={select}
          renderOption={renderOption}
          required={required}
          selectedId={value?.id ?? null}
          view={resultsView}
        />
        {activity.pagination === "loading" ? (
          <p className="py-2 text-center text-xs text-muted-foreground">{labels.loading}</p>
        ) : null}
        {activity.pagination === "error" ? (
          <div
            className="flex flex-wrap items-center justify-center gap-2 px-2 py-2 text-center text-xs text-muted-foreground"
            role="alert"
          >
            <span className="min-w-0 break-words">{labels.loadMoreError}</span>
            <Button onClick={loadNextPage} size="sm" type="button" variant="ghost">
              {labels.retry}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function liveStatus({
  emptyMessage,
  isUpdatingCriteria,
  itemCount,
  labels,
  resultsView,
}: {
  emptyMessage: string;
  isUpdatingCriteria: boolean;
  itemCount: number;
  labels: SingleSelectPickerLabels;
  resultsView: ResultsView;
}): string {
  if (resultsView === "loading" || isUpdatingCriteria) return labels.loading;
  if (resultsView === "ready") return labels.resultsCount(itemCount);
  if (resultsView === "error") return "";
  return emptyMessage;
}

function resultsViewOf({ activity, base }: ResolvedContentState): ResultsView {
  switch (base.kind) {
    case "empty":
      return activity.refetchFailed ? "error" : "empty";
    case "error":
    case "restricted":
    case "unavailable":
      return "error";
    case "loading":
      return "loading";
    case "ready":
      return "ready";
    default:
      return assertNever(base);
  }
}

function SingleSelectResults<TOption extends Identified>({
  emptyMessage,
  idPrefix,
  items,
  labels,
  onRetry,
  onSelect,
  renderOption,
  required,
  selectedId,
  view,
}: {
  emptyMessage: string;
  idPrefix: string;
  items: TOption[];
  labels: SingleSelectPickerLabels;
  onRetry: () => void;
  onSelect: (option: TOption) => void;
  renderOption: (option: TOption) => ReactNode;
  required: boolean;
  selectedId: Nullable<string>;
  view: ResultsView;
}) {
  if (view === "loading") {
    return (
      <div aria-busy aria-hidden className="flex flex-col gap-1">
        {Array.from({ length: SINGLE_SELECT_PICKER.skeletonCount }, (_, index) => (
          <div className="flex items-center gap-3 p-2" key={index}>
            <Skeleton className="size-4 shrink-0 rounded-full" />
            <Skeleton className="h-12 w-9 shrink-0 rounded-sm" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (view === "error") {
    return (
      <div
        className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-muted-foreground"
        role="alert"
      >
        <p className="min-w-0 break-words">{labels.loadError}</p>
        <Button onClick={onRetry} size="sm" type="button" variant="ghost">
          {labels.retry}
        </Button>
      </div>
    );
  }

  if (view === "empty") {
    return (
      <p aria-hidden className="px-3 py-6 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }

  return (
    <RadioGroup
      aria-label={labels.results}
      className="gap-1"
      onValueChange={(nextId) => {
        const option = items.find((item) => item.id === nextId);
        if (option === undefined) return;
        onSelect(option);
      }}
      required={required}
      value={selectedId ?? ""}
    >
      {items.map((option) => {
        const optionInputId = `${idPrefix}-option-${option.id}`;

        return (
          <Label
            className={cn(
              "cursor-pointer items-center gap-3 rounded-lg border border-transparent p-2 font-normal transition-colors hover:border-accent-border hover:bg-secondary/50 has-[:focus-visible]:bg-secondary/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ring",
              selectedId === option.id && "border-primary bg-secondary/40 ring-1 ring-primary",
            )}
            htmlFor={optionInputId}
            key={option.id}
          >
            <RadioGroupItem id={optionInputId} value={option.id} />
            {renderOption(option)}
          </Label>
        );
      })}
    </RadioGroup>
  );
}
