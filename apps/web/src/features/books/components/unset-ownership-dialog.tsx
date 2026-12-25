"use client";

import type { BookView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { settledIds } from "@/components/bulk-selection/operation-model";
import { useBulkOperation } from "@/components/bulk-selection/use-bulk-operation";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { ownershipStatuses } from "@/lib/book-status";
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { cn } from "@/lib/utils";

import type { LibraryBooksPage } from "../api/use-books";
import type { UnsetOwnershipTarget } from "../model/unset-ownership";

import { bookKeys } from "../api/book-keys";
import { useBulkOwnershipStatus } from "../api/use-book-actions";
import { useLibraryBooks } from "../api/use-books";
import { useBookReadBack } from "../hooks/use-book-bulk-operations";
import { useStatusTarget } from "../hooks/use-status-target";
import { outcomeOfWrite } from "../model/book-bulk-outcomes";
import { booksSharingIdentity } from "../model/book-edition";
import { bulkAsRequested } from "../model/bulk-result";
import { toKnownBook } from "../model/known-book";
import { shownBooksToAdd, UNSET_OWNERSHIP, unsetOwnershipParams } from "../model/unset-ownership";
import { useBookEdition } from "../model/use-book-edition";
import {
  BookPickerLoadError,
  BookPickerNotice,
  BookPickerResults,
  BookPickerSelected,
} from "./book-picker";
import { BookOperationResult } from "./book-selection-items";
import { StatusChipGroup } from "./status-chip-group";
import { StatusPreviewSummary } from "./status-preview-summary";

const PICKER_SCROLL_AREA =
  "rounded-lg border border-border [&>[data-slot=scroll-area-viewport]>div]:block!";

const UNSET_SOURCE = {
  booksOf: (page: LibraryBooksPage) => page.items,
  queryKey: bookKeys.lists,
} as const;

export function UnsetOwnershipDialog({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("books.unsetOwnership");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("subtitle")}
      initialFocus={focusDialogContent}
      size="wide"
      title={t("title")}
    >
      <UnsetOwnershipForm {...form} />
    </FormDialogFrame>
  );
}

function UnsetOwnershipForm({ onCancel, onDone, onDraftChange }: FormDialogControls) {
  const t = useTranslations("books.unsetOwnership");
  const tMode = useTranslations("common.bulkSelection.mode");
  const tResult = useTranslations("common.bulkSelection.result");
  const tSaved = useTranslations("books.library.bulkResult");
  const tOptions = useTranslations("books.ownershipStatus.options");
  const tPicker = useTranslations("books.singlePicker");
  const editionOf = useBookEdition();
  const readBackOf = useBookReadBack(UNSET_SOURCE);
  const selectedPaneRef = useRef<HTMLElement>(null);

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<BookView[]>([]);
  const [target, setTarget] = useState<Nullable<UnsetOwnershipTarget>>(null);
  const debouncedSearch = useDebouncedValue(search, UNSET_OWNERSHIP.searchDebounceMs);

  const operation = useBulkOperation(null);
  const setOwnership = useBulkOwnershipStatus();
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoadingError,
    isPending,
    isPlaceholderData,
    refetch,
  } = useLibraryBooks(unsetOwnershipParams(debouncedSearch));

  const outcomes = operation.state?.items ?? [];
  const settled = new Set(settledIds(outcomes));
  const unconfirmed = new Set(operation.unresolvedIds);
  const chosen = selected.filter(({ id }) => !settled.has(id));
  const chosenIds = new Set(chosen.map(({ id }) => id));
  const isUnresolved = chosen.some(({ id }) => unconfirmed.has(id));
  const isAtLimit = chosen.length >= UNSET_OWNERSHIP.selectedMax;

  const results = (data?.pages ?? [])
    .flatMap((page) => page.items)
    .filter(({ id }) => !settled.has(id));
  const isStale = isPlaceholderData || search.trim() !== debouncedSearch.trim();
  const { fitting, missingCount } = shownBooksToAdd({ chosen, shown: results });
  const listedBooks = [...results, ...selected];
  const ambiguousIds = booksSharingIdentity(listedBooks);
  const editionById = new Map(
    listedBooks.filter(({ id }) => ambiguousIds.has(id)).map((book) => [book.id, editionOf(book)]),
  );

  const { isReady, preview } = useStatusTarget({
    input:
      target === null || chosen.length === 0
        ? null
        : { bookIds: [...chosenIds], expectedSource: "none", kind: "ownership", target },
    isPaused: operation.isPending,
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: chosen.length > 0 || target !== null,
    isPending: operation.isPending,
    isUnresolved: operation.unresolvedIds.length > 0,
  });

  const statusOptions = UNSET_OWNERSHIP.bulkStatuses.flatMap((value) => {
    const entry = ownershipStatuses.find((option) => option.value === value);
    if (entry === undefined) return [];
    return [{ icon: <UiIcon name={entry.icon} size={16} />, label: tOptions(value), value }];
  });

  function pick(book: BookView) {
    if (isStale || isAtLimit || chosenIds.has(book.id)) return;
    setSelected([...chosen, book]);
  }

  function remove(book: BookView) {
    setSelected(chosen.filter(({ id }) => id !== book.id));
  }

  function selectShownLabel() {
    if (fitting.length > 0 && fitting.length < missingCount) {
      return t("selectFirstShown", { count: fitting.length, total: missingCount });
    }
    return t("selectAllShown", { count: results.length });
  }

  async function saveOwnership() {
    if (target === null || !isReady || isUnresolved) return;
    setSelected(chosen);
    const run = await operation.run({
      hasForm: true,
      ids: [...chosenIds],
      readBack: readBackOf({
        change: "statusChanged",
        isAsRequested: bulkAsRequested.ownership(target),
      }),
      retry: (ids) => {
        const retried = new Set(ids);
        setSelected((current) => current.filter(({ id }) => retried.has(id)));
      },
      success: (count) => tSaved("ownershipChanged", { count }),
      title: t("title"),
      write: async (bookIds) =>
        outcomeOfWrite(
          await setOwnership.mutateAsync({
            bookIds,
            expectedSource: "none",
            ownershipStatus: target,
          }),
        ),
    });
    if (run === null || run.isRejected || run.isStale) return;
    const isFulfilled = run.items.every(
      ({ outcome }) => outcome === "already" || outcome === "changed",
    );
    if (isFulfilled && operation.unresolvedIds.length === 0) onDone();
  }

  function renderResults(): ReactNode {
    if (isLoadingError && !isStale) {
      return <BookPickerLoadError message={tPicker("loadError")} onRetry={() => void refetch()} />;
    }
    if (results.length === 0) {
      if (isPending || isStale) return <BookPickerNotice>{tPicker("loading")}</BookPickerNotice>;
      return (
        <BookPickerNotice>
          {debouncedSearch.trim() === "" ? t("empty") : tPicker("noMatch")}
        </BookPickerNotice>
      );
    }
    return (
      <BookPickerResults
        editionById={editionById}
        isAtLimit={isAtLimit}
        isLocked={isStale}
        onPick={pick}
        onRemove={remove}
        results={results}
        selectedIds={chosenIds}
      />
    );
  }

  return (
    <>
      <FormDialogForm isBusy={operation.isPending} onSubmit={() => void saveOwnership()}>
        <FormDialogBody>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-sans text-sm font-medium text-ink">{t("library")}</h3>
                <Button
                  className="h-auto min-h-11 whitespace-normal sm:min-h-8"
                  disabled={fitting.length === 0 || isStale}
                  onClick={() => setSelected([...chosen, ...fitting])}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {selectShownLabel()}
                </Button>
              </div>
              <div className="relative flex items-center">
                <UiIcon
                  aria-hidden
                  className="pointer-events-none absolute left-3 text-muted-foreground"
                  name="search"
                  size={18}
                />
                <Input
                  aria-label={t("search")}
                  autoComplete="off"
                  className="h-10 pl-10"
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                  placeholder={t("search")}
                  value={search}
                />
              </div>
              <p
                aria-live="polite"
                className={
                  isAtLimit
                    ? "rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
                    : "sr-only"
                }
              >
                {isAtLimit
                  ? tMode("limitReachedBooks", { max: UNSET_OWNERSHIP.selectedMax })
                  : null}
              </p>
              <ScrollArea className={cn("h-72", PICKER_SCROLL_AREA)}>
                {renderResults()}
                {hasNextPage && !isStale ? (
                  <div className="px-2 pb-2">
                    <Button
                      className="w-full"
                      loading={isFetchingNextPage}
                      onClick={() => void fetchNextPage()}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {t("loadMore")}
                    </Button>
                  </div>
                ) : null}
              </ScrollArea>
            </section>

            <section
              className="flex min-w-0 flex-col gap-3 outline-none"
              ref={selectedPaneRef}
              tabIndex={-1}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-sans text-sm font-medium text-ink">
                  {t("selected", { count: chosen.length })}
                </h3>
                {chosen.length > 0 ? (
                  <Button
                    onClick={() => {
                      setSelected([]);
                      selectedPaneRef.current?.focus();
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    {t("clear")}
                  </Button>
                ) : null}
              </div>
              <ScrollArea className={cn("h-48", PICKER_SCROLL_AREA)}>
                <BookPickerSelected
                  books={chosen}
                  editionById={editionById}
                  onLastRemoved={() => selectedPaneRef.current?.focus()}
                  onRemove={remove}
                />
              </ScrollArea>
              <StatusChipGroup
                chipClassName="max-sm:gap-1 max-sm:px-3.5 max-sm:py-1.5 max-sm:text-sm max-sm:[&_svg]:size-3.5"
                label={t("statusLabel")}
                onValueChange={(next) => {
                  const match = UNSET_OWNERSHIP.bulkStatuses.find((value) => value === next);
                  if (match !== undefined) setTarget(match);
                }}
                options={statusOptions}
                value={target ?? ""}
              />
              {target === null ? (
                <p className="text-sm text-muted-foreground">{t("statusLabel")}</p>
              ) : null}
              <StatusPreviewSummary preview={preview} />
              {isUnresolved ? (
                <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
                  {tResult("noBlindRetry")}
                </p>
              ) : null}
              {outcomes.length > settled.size ? (
                <Button
                  className="min-h-11 self-start"
                  onClick={() => operation.setIsReviewOpen(true)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {tResult("review")}
                </Button>
              ) : null}
            </section>
          </div>
        </FormDialogBody>
        <FormDialogFooter
          isBusy={operation.isPending}
          isSubmitDisabled={!isReady || isUnresolved}
          onCancel={onCancel}
          submitLabel={t("submit")}
        />
      </FormDialogForm>
      <BookOperationResult
        knownBooks={new Map(listedBooks.map((book) => [book.id, toKnownBook(book)]))}
        operation={operation}
      />
    </>
  );
}
