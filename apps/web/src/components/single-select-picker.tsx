"use client";

import type { Nullable } from "@app/shared";
import type { FocusEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode, Ref } from "react";

import { useEffect, useEffectEvent, useRef, useState } from "react";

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
  actionClassName: "min-h-11 sm:min-h-0",
  arrowSteps: new Map([
    ["ArrowDown", 1],
    ["ArrowLeft", -1],
    ["ArrowRight", 1],
    ["ArrowUp", -1],
  ]),
  enabledOptionSelector: "[role='radio']:not(:disabled)",
  skeletonCount: 4,
} as const;

export type BrowsedOptions = {
  optionCount: number;
  selectableCount: number;
};

export type SingleSelectPickerLabels = {
  change: string;
  clear?: string;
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

type ResultsView = "empty" | "error" | "loading" | "ready";

type SelectedValueSlots<TValue> = {
  action: ReactNode;
  detailsId: string;
  value: TValue;
};

type SingleSelectPickerProps<TOption extends Identified, TValue extends Identified> = {
  appliedSearch: string;
  blockedReason?: (option: TOption) => Nullable<string>;
  describedBy?: string;
  disabled?: boolean;
  id: string;
  invalid?: boolean;
  labelledBy: string;
  labels: SingleSelectPickerLabels;
  onChange: (option: TOption) => void;
  onClear?: () => void;
  onReselect?: (option: TOption) => void;
  onSearchChange: (search: string) => void;
  ref?: Ref<HTMLInputElement>;
  renderBrowseNotice?: (options: BrowsedOptions) => ReactNode;
  renderOption: (option: TOption) => ReactNode;
  renderOptionAction?: (option: TOption) => ReactNode;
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
  blockedReason = () => null,
  describedBy,
  disabled = false,
  id,
  invalid = false,
  labelledBy,
  labels,
  onChange,
  onClear,
  onReselect,
  onSearchChange,
  ref,
  renderBrowseNotice,
  renderOption,
  renderOptionAction,
  renderValue,
  required = false,
  results,
  search,
  staleResultsClassName,
  value,
}: SingleSelectPickerProps<TOption, TValue>) {
  const [isChanging, setIsChanging] = useState(false);

  const pickerRef = useRef<HTMLDivElement>(null);
  const changeButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const pendingFocusRef = useRef<Nullable<PendingFocus>>(null);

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
  const isAwaitingSearch = search.trim() !== appliedSearch.trim();
  const isStale = isAwaitingSearch || activity.update === "updating-criteria";
  const settledView = resultsViewOf(state);
  const resultsView = isAwaitingSearch && settledView !== "ready" ? "loading" : settledView;
  const canLoadMore = activity.canLoadMore && !isStale;
  const isBrowseSettled =
    !hasSearch && !isStale && (resultsView === "empty" || resultsView === "ready");
  const browseNotice = isBrowseSettled
    ? (renderBrowseNotice?.({
        optionCount: options.length,
        selectableCount: options.filter((option) => blockedReason(option) === null).length,
      }) ?? null)
    : null;
  const isListOverValue = isChanging && value !== null;

  function loadNextPage() {
    if (canLoadMore) void fetchNextPage();
  }

  const { onScroll, scrollRef } = useInfiniteScroll({
    hasNextPage: activity.pagination === "idle" && canLoadMore,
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

  const cancelChangeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing) return;
    if (!(event.target instanceof Node) || !pickerRef.current?.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    showSelected("change");
  });

  useEffect(() => {
    if (!isListOverValue) return;
    const onKeyDown = (event: KeyboardEvent) => cancelChangeOnEscape(event);
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [isListOverValue]);

  function attachSearchInput(element: Nullable<HTMLInputElement>) {
    searchInputRef.current = element;
    if (typeof ref === "function") {
      ref(element);
      return;
    }
    if (ref === null || ref === undefined) return;
    ref.current = element;
  }

  function showSelected(focus: PendingFocus) {
    pendingFocusRef.current = focus;
    setIsChanging(false);
    onSearchChange("");
  }

  function reopenList() {
    pendingFocusRef.current = "search";
    setIsChanging(true);
    onSearchChange("");
  }

  function clearSelected() {
    pendingFocusRef.current = "search";
    onClear?.();
  }

  function pick(option: TOption) {
    if (disabled || isStale || blockedReason(option) !== null) return;
    if (option.id === value?.id) onReselect?.(option);
    else onChange(option);
    showSelected("change");
  }

  function leavePicker(event: FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (value === null) return;
    showSelected(event.relatedTarget instanceof HTMLElement ? event.relatedTarget : "change");
  }

  if (value !== null && !isChanging) {
    return (
      <div aria-labelledby={labelledBy} role="group">
        {renderValue({
          action: (
            <span className="flex shrink-0 items-center gap-1">
              <Button
                aria-describedby={selectedDetailsId}
                className={SINGLE_SELECT_PICKER.actionClassName}
                disabled={disabled}
                onClick={reopenList}
                ref={changeButtonRef}
                size="sm"
                type="button"
                variant="ghost"
              >
                {labels.change}
              </Button>
              {onClear === undefined ? null : (
                <Button
                  aria-describedby={selectedDetailsId}
                  className={SINGLE_SELECT_PICKER.actionClassName}
                  disabled={disabled}
                  onClick={clearSelected}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {labels.clear}
                </Button>
              )}
            </span>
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
      ref={pickerRef}
      role="group"
    >
      <div className="flex items-center gap-2">
        <Input
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-label={labels.search}
          autoComplete="off"
          className="h-11 sm:h-10"
          disabled={disabled}
          id={id}
          isClearable={!disabled}
          onChange={(event) => onSearchChange(event.target.value)}
          onClear={() => onSearchChange("")}
          onKeyDown={keepParentFormUnsubmitted}
          placeholder={labels.search}
          ref={attachSearchInput}
          value={search}
        />
        {value === null ? null : (
          <Button
            className={cn("shrink-0", SINGLE_SELECT_PICKER.actionClassName)}
            disabled={disabled}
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
        {browseNotice === null
          ? liveStatus({
              emptyMessage,
              isStale,
              itemCount: options.length,
              labels,
              resultsView,
            })
          : null}
      </p>

      {browseNotice ?? (
        <div
          aria-busy={isStale}
          className={cn(
            "max-h-64 overflow-y-auto rounded-lg border p-1 transition-colors",
            isStale
              ? `border-dashed border-accent-border ${staleResultsClassName}`
              : "border-border",
          )}
          key={appliedSearch}
          onKeyDownCapture={steerOptions}
          onScroll={onScroll}
          ref={scrollRef}
        >
          {isStale && resultsView === "ready" ? (
            <p className="py-2 text-center text-xs text-muted-foreground">{labels.loading}</p>
          ) : null}
          <SingleSelectResults
            blockedReason={blockedReason}
            disabled={disabled || isStale}
            emptyMessage={emptyMessage}
            idPrefix={id}
            items={options}
            labels={labels}
            onPick={pick}
            onRetry={() => void refetch()}
            renderOption={renderOption}
            renderOptionAction={renderOptionAction}
            required={required}
            selectedId={value?.id ?? null}
            view={resultsView}
          />
          {activity.pagination === "loading" ? (
            <p className="py-2 text-center text-xs text-muted-foreground">{labels.loading}</p>
          ) : null}
          {activity.pagination === "error" && !isStale ? (
            <div
              className="flex flex-wrap items-center justify-center gap-2 px-2 py-2 text-center text-xs text-muted-foreground"
              role="alert"
            >
              <span className="min-w-0 break-words">{labels.loadMoreError}</span>
              <Button
                className={SINGLE_SELECT_PICKER.actionClassName}
                onClick={loadNextPage}
                size="sm"
                type="button"
                variant="ghost"
              >
                {labels.retry}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function keepParentFormUnsubmitted(event: ReactKeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") event.preventDefault();
}

function liveStatus({
  emptyMessage,
  isStale,
  itemCount,
  labels,
  resultsView,
}: {
  emptyMessage: string;
  isStale: boolean;
  itemCount: number;
  labels: SingleSelectPickerLabels;
  resultsView: ResultsView;
}): string {
  if (resultsView === "loading" || isStale) return labels.loading;
  if (resultsView === "ready") return labels.resultsCount(itemCount);
  if (resultsView === "error") return "";
  return emptyMessage;
}

function resultsViewOf({ activity, base }: ResolvedContentState): ResultsView {
  switch (base.kind) {
    case "empty":
      if (activity.refetchFailed) return "error";
      return activity.pagination === "idle" || activity.pagination === "loading"
        ? "loading"
        : "empty";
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
  blockedReason,
  disabled,
  emptyMessage,
  idPrefix,
  items,
  labels,
  onPick,
  onRetry,
  renderOption,
  renderOptionAction,
  required,
  selectedId,
  view,
}: {
  blockedReason: (option: TOption) => Nullable<string>;
  disabled: boolean;
  emptyMessage: string;
  idPrefix: string;
  items: TOption[];
  labels: SingleSelectPickerLabels;
  onPick: (option: TOption) => void;
  onRetry: () => void;
  renderOption: (option: TOption) => ReactNode;
  renderOptionAction?: (option: TOption) => ReactNode;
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
        <Button
          className={SINGLE_SELECT_PICKER.actionClassName}
          onClick={onRetry}
          size="sm"
          type="button"
          variant="ghost"
        >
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
      disabled={disabled}
      required={required}
      value={selectedId ?? ""}
    >
      {items.map((option) => {
        const optionInputId = `${idPrefix}-option-${option.id}`;
        const reason = blockedReason(option);
        const isPickable = !disabled && reason === null;

        return (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-lg border border-transparent transition-colors",
              isPickable && "hover:border-accent-border hover:bg-secondary/50",
              selectedId === option.id && "border-primary bg-secondary/40 ring-1 ring-primary",
            )}
            key={option.id}
          >
            <Label
              className={cn(
                "min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg p-2 leading-snug font-normal has-[:focus-visible]:bg-secondary/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-ring",
                isPickable ? "cursor-pointer" : "cursor-not-allowed",
                reason !== null && "opacity-60",
              )}
              htmlFor={optionInputId}
            >
              <RadioGroupItem
                disabled={reason !== null}
                id={optionInputId}
                onClick={() => onPick(option)}
                value={option.id}
              />
              {renderOption(option)}
              {reason === null ? null : (
                <span className="max-w-24 shrink-0 text-right text-xs text-muted-foreground sm:max-w-none">
                  {reason}
                </span>
              )}
            </Label>
            {renderOptionAction?.(option)}
          </div>
        );
      })}
    </RadioGroup>
  );
}

function steerOptions(event: ReactKeyboardEvent<HTMLDivElement>) {
  const option = event.target;
  if (!(option instanceof HTMLElement) || !option.matches("[role='radio']")) return;

  if (event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    option.click();
    return;
  }

  const step = SINGLE_SELECT_PICKER.arrowSteps.get(event.key);
  if (step === undefined) return;
  event.preventDefault();
  event.stopPropagation();
  const enabledOptions = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(SINGLE_SELECT_PICKER.enabledOptionSelector),
  );
  const nextIndex = enabledOptions.indexOf(option) + step + enabledOptions.length;
  enabledOptions[nextIndex % enabledOptions.length]?.focus();
}
