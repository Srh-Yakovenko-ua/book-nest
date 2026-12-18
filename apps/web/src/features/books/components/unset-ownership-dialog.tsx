"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { assertNever } from "@/lib/assert-never";
import { ownershipStatuses } from "@/lib/book-status";
import { cn } from "@/lib/utils";

import type { UnsetOwnershipTarget } from "../model/unset-ownership";

import { useBulkOwnershipStatus } from "../api/use-book-actions";
import { useLibraryBooks } from "../api/use-books";
import { useMarkOwned, useWantToBuy } from "../api/use-ownership";
import { UNSET_OWNERSHIP, unsetOwnershipParams } from "../model/unset-ownership";
import { BOOK_PICKER_SCROLL_AREA, BookPickerResults, BookPickerSelected } from "./book-picker";
import { StatusChipGroup } from "./status-chip-group";

export function UnsetOwnershipDialog({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("books.unsetOwnership");

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("subtitle")}</DialogDescription>
        </DialogHeader>
        {open ? <UnsetOwnershipForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function UnsetOwnershipForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("books.unsetOwnership");
  const tOptions = useTranslations("books.ownershipStatus.options");
  const tReading = useTranslations("books.readingStatus.options");
  const tCommon = useTranslations("common");

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<BookView[]>([]);
  const [status, setStatus] = useState<UnsetOwnershipTarget>(UNSET_OWNERSHIP.defaultStatus);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  const debouncedSearch = useDebouncedValue(search, UNSET_OWNERSHIP.searchDebounceMs);

  const setOwnership = useBulkOwnershipStatus();
  const markOwned = useMarkOwned();
  const wantToBuy = useWantToBuy();
  const isSaving = setOwnership.isPending || markOwned.isPending || wantToBuy.isPending;
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isPending, isPlaceholderData } =
    useLibraryBooks(unsetOwnershipParams(debouncedSearch));

  const results = (data?.pages ?? []).flatMap((page) => page.items);
  const isAwaitingResults = isPending || (isPlaceholderData && results.length === 0);
  const selectedIds = new Set(selected.map((book) => book.id));

  const statusOptions = UNSET_OWNERSHIP.bulkStatuses.flatMap((value) => {
    const entry = ownershipStatuses.find((option) => option.value === value);
    if (entry === undefined) return [];
    return [{ icon: <UiIcon name={entry.icon} size={16} />, label: tOptions(value), value }];
  });

  function toggle(book: BookView) {
    setSelected((current) =>
      current.some((entry) => entry.id === book.id)
        ? current.filter((entry) => entry.id !== book.id)
        : [...current, book],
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

  function submit() {
    const [firstBook, ...otherBooks] = selected;
    if (firstBook === undefined || isSaving) return;
    if (otherBooks.length === 0) {
      submitSingle(firstBook.id);
      return;
    }
    setOwnership.mutate(
      { bookIds: selected.map((book) => book.id), ownershipStatus: status },
      {
        onError: () => toast.error(t("error")),
        onSuccess: (result) => {
          toast.success(t("toast", { count: result.affected }));
          onDone();
        },
      },
    );
  }

  function submitSingle(bookId: string) {
    const callbacks = {
      onError: () => toast.error(t("error")),
      onSuccess: () => {
        toast.success(t("toast", { count: 1 }));
        onDone();
      },
    };
    switch (status) {
      case "owned":
        markOwned.mutate(bookId, callbacks);
        return;
      case "want_to_buy":
        wantToBuy.mutate({ id: bookId, payload: {} }, callbacks);
        return;
      default:
        assertNever(status);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-ink">{t("library")}</h3>
          <Button
            disabled={results.length === 0 || isSelectingAll}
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
        <ScrollArea className={cn("h-72", BOOK_PICKER_SCROLL_AREA)}>
          <BookPickerResults
            emptyLabel={t("empty")}
            isPending={isAwaitingResults}
            loadingLabel={tCommon("loading")}
            onToggle={toggle}
            readingLabel={(readingStatus) => tReading(readingStatus)}
            results={results}
            selectedIds={selectedIds}
          />
          {hasNextPage ? (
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

      <section className="flex min-w-0 flex-col gap-3">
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
        <ScrollArea className={cn("h-48", BOOK_PICKER_SCROLL_AREA)}>
          <BookPickerSelected
            books={selected}
            emptyLabel={t("emptySelected")}
            onRemove={toggle}
            removeLabel={t("removeSelected")}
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
        <Button disabled={selected.length === 0 || isSaving} loading={isSaving} onClick={submit}>
          {t("submit")}
        </Button>
      </section>
    </div>
  );
}
