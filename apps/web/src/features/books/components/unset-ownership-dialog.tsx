"use client";

import type { BookView, BulkActionResult } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { assertNever } from "@/lib/assert-never";
import { ownershipStatuses } from "@/lib/book-status";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { linkSavedToast } from "@/lib/recovery-feedback";
import { cn } from "@/lib/utils";

import type { UnsetOwnershipTarget } from "../model/unset-ownership";

import { useReadFreshBook } from "../api/use-book";
import { useBulkOwnershipStatus } from "../api/use-book-actions";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useLibraryBooks } from "../api/use-books";
import { useMarkOwned, useWantToBuy } from "../api/use-ownership";
import { booksSharingIdentity } from "../model/book-edition";
import { UNSET_OWNERSHIP, unsetOwnershipParams } from "../model/unset-ownership";
import { useBookEdition } from "../model/use-book-edition";
import {
  BookPickerLoadError,
  BookPickerNotice,
  BookPickerResults,
  BookPickerSelected,
} from "./book-picker";
import { StatusChipGroup } from "./status-chip-group";

const PICKER_SCROLL_AREA =
  "rounded-lg border border-border [&>[data-slot=scroll-area-viewport]>div]:block!";

export function UnsetOwnershipDialog({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("books.unsetOwnership");
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog onOpenChange={(next) => !isSaving && onOpenChange(next)} open={open}>
      <DialogContent
        aria-busy={isSaving}
        className="sm:max-w-3xl"
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("subtitle")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <UnsetOwnershipForm onDone={() => onOpenChange(false)} onPendingChange={setIsSaving} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function UnsetOwnershipForm({
  onDone,
  onPendingChange,
}: {
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
}) {
  const t = useTranslations("books.unsetOwnership");
  const tOptions = useTranslations("books.ownershipStatus.options");
  const tPicker = useTranslations("books.singlePicker");
  const editionOf = useBookEdition();
  const selectedPaneRef = useRef<HTMLElement>(null);

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<BookView[]>([]);
  const [status, setStatus] = useState<UnsetOwnershipTarget>(UNSET_OWNERSHIP.defaultStatus);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  const debouncedSearch = useDebouncedValue(search, UNSET_OWNERSHIP.searchDebounceMs);

  const setOwnership = useBulkOwnershipStatus();
  const markOwned = useMarkOwned();
  const wantToBuy = useWantToBuy();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const { isChecking, isUnresolved, notice, submit } = useSubmissionOutcome();
  const isSaving = setOwnership.isPending || markOwned.isPending || wantToBuy.isPending;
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

  const results = (data?.pages ?? []).flatMap((page) => page.items);
  const isStale = isPlaceholderData || search.trim() !== debouncedSearch.trim();
  const selectedIds = new Set(selected.map((book) => book.id));
  const knownBooks = [...results, ...selected];
  const ambiguousIds = booksSharingIdentity(knownBooks);
  const editionById = new Map(
    knownBooks.filter(({ id }) => ambiguousIds.has(id)).map((book) => [book.id, editionOf(book)]),
  );

  const statusOptions = UNSET_OWNERSHIP.bulkStatuses.flatMap((value) => {
    const entry = ownershipStatuses.find((option) => option.value === value);
    if (entry === undefined) return [];
    return [{ icon: <UiIcon name={entry.icon} size={16} />, label: tOptions(value), value }];
  });

  function pick(book: BookView) {
    if (isStale || selectedIds.has(book.id)) return;
    setSelected([...selected, book]);
  }

  function remove(book: BookView) {
    setSelected(selected.filter((entry) => entry.id !== book.id));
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
        isAtLimit={false}
        isLocked={isStale || isSelectingAll}
        onPick={pick}
        onRemove={remove}
        results={results}
        selectedIds={selectedIds}
      />
    );
  }

  async function selectAll() {
    setIsSelectingAll(true);
    try {
      let pages = data?.pages ?? [];
      let more = hasNextPage;
      while (more) {
        const nextResult = await fetchNextPage();
        pages = nextResult.data?.pages ?? pages;
        more = nextResult.hasNextPage;
      }
      setSelected(pages.flatMap((page) => page.items));
    } finally {
      setIsSelectingAll(false);
    }
  }

  function saveOwnership() {
    const [firstBook, ...otherBooks] = selected;
    if (firstBook === undefined || isSaving || isUnresolved) return;
    onPendingChange(true);
    let savedCount = 1;
    void submit({
      onRejected: () => toast.error(t("error")),
      onSaved: ({ isMounted, result }) => {
        linkSavedToast({
          toastId: toast.success(t("toast", { count: savedCount })),
          write: result,
        });
        if (isMounted) onDone();
      },
      refreshVerified: () => syncBook(firstBook),
      verify:
        otherBooks.length === 0
          ? async () => (await readFreshBook(firstBook.id)).ownershipStatus === status
          : null,
      write: async () => {
        try {
          if (otherBooks.length === 0) return await saveSingle(firstBook.id);
          const result = await saveMany();
          savedCount = result.affected;
          return result;
        } finally {
          onPendingChange(false);
        }
      },
    });
  }

  function saveMany(): Promise<BulkActionResult> {
    const bookIds = selected.map((book) => book.id);
    return setOwnership.mutateAsync({ bookIds, ownershipStatus: status });
  }

  function saveSingle(bookId: string): Promise<BookView> {
    switch (status) {
      case "owned":
        return markOwned.mutateAsync(bookId);
      case "want_to_buy":
        return wantToBuy.mutateAsync({ id: bookId, payload: {} });
      default:
        return assertNever(status);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-ink">{t("library")}</h3>
          <Button
            disabled={results.length === 0 || isSelectingAll || isStale}
            loading={isSelectingAll}
            onClick={() => void selectAll()}
            size="sm"
            variant="ghost"
          >
            {t("selectAll")}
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
            placeholder={t("search")}
            value={search}
          />
        </div>
        <ScrollArea className={cn("h-72", PICKER_SCROLL_AREA)}>
          {renderResults()}
          {hasNextPage && !isStale ? (
            <div className="px-2 pb-2">
              <Button
                className="w-full"
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
                size="sm"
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
          <h3 className="text-sm font-medium text-ink">
            {t("selected", { count: selected.length })}
          </h3>
          {selected.length > 0 ? (
            <Button onClick={() => setSelected([])} size="sm" variant="ghost">
              {t("clear")}
            </Button>
          ) : null}
        </div>
        <ScrollArea className={cn("h-48", PICKER_SCROLL_AREA)}>
          <BookPickerSelected
            books={selected}
            editionById={editionById}
            onLastRemoved={() => selectedPaneRef.current?.focus()}
            onRemove={remove}
          />
        </ScrollArea>
        <StatusChipGroup
          chipClassName="max-sm:gap-1 max-sm:px-3.5 max-sm:py-1.5 max-sm:text-[0.8125rem] max-sm:[&_svg]:size-3.5"
          label={t("statusLabel")}
          onValueChange={(next) => {
            const match = UNSET_OWNERSHIP.bulkStatuses.find((value) => value === next);
            if (match !== undefined) setStatus(match);
          }}
          options={statusOptions}
          value={status}
        />
        <UnknownOutcomeNotice state={notice} />
        <Button
          disabled={selected.length === 0 || isSaving || isChecking || isUnresolved}
          loading={isSaving}
          onClick={saveOwnership}
        >
          {t("submit")}
        </Button>
      </section>
    </div>
  );
}
