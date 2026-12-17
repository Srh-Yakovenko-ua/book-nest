"use client";

import type { BookView, Nullable } from "@app/shared";
import type { FormEvent } from "react";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useDeferredValue, useState } from "react";

import type { LibraryPresence } from "@/features/books/api/use-library-presence";
import type { ResolvedContentState } from "@/lib/content-state";

import { BookCoverFallback } from "@/components/book-cover-fallback";
import { UiIcon } from "@/components/icons";
import { PickerNoEntities } from "@/components/picker-no-entities";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useLibraryBooks } from "@/features/books/api/use-books";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { libraryListParams } from "@/features/books/model/library-query";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";
import { cn } from "@/lib/utils";
import { BooksControllerListSort } from "@/shared/api/generated/model";

const PICKER_PAGE_SIZE = 20;
const PICKER_SKELETON_COUNT = 4;

type DedicationBookPickerDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type DedicationPickerNotice = "allDedicated" | "noBooks";

type PickerListView = "empty" | "error" | "loading" | "ready";

type PickerNoticeCopy = {
  action: string;
  message: string;
};

export function DedicationBookPickerDialog({
  onOpenChange,
  open,
}: DedicationBookPickerDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        {open ? <PickerForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function dedicationPickerNotice({
  isUnfilteredEmpty,
  library,
}: {
  isUnfilteredEmpty: boolean;
  library: LibraryPresence;
}): Nullable<DedicationPickerNotice> {
  if (!isUnfilteredEmpty || library.kind !== "ready") return null;
  return library.total === 0 ? "noBooks" : "allDedicated";
}

function PickerCover({ alt, seed, src }: { alt: string; seed: string; src?: string }) {
  if (src === undefined) {
    return (
      <BookCoverFallback alt={alt} className="aspect-3/4 w-9 rounded-sm" seed={seed} sizes="36px" />
    );
  }

  return (
    <div className="relative aspect-[3/4] w-9 shrink-0 overflow-hidden rounded-sm bg-accent">
      <Image alt={alt} className="object-cover" fill sizes="36px" src={src} unoptimized />
    </div>
  );
}

function PickerForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("dedications.picker");
  const tBooks = useTranslations("books");
  const tState = useTranslations("common.contentState");
  const router = useRouter();
  const library = useLibraryPresence();

  const [selectedBookId, setSelectedBookId] = useState<null | string>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim();

  const listParams = libraryListParams({
    hasDedication: "false",
    pageSize: PICKER_PAGE_SIZE,
    sort: BooksControllerListSort.title_asc,
    ...(query === "" ? {} : { q: query }),
  });
  const books = useLibraryBooks(listParams);
  const loaded = books.data?.pages
    .flatMap((page) => page.items)
    .filter((book) => (book.dedication ?? "").trim() === "");
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: query !== "" },
    loadedCount: loaded?.length,
    pageCount: books.data?.pages.length,
    request: toContentRequest(books),
  });
  const { activity, base } = state;
  const listView = pickerListViewOf(state);
  const notice = dedicationPickerNotice({
    isUnfilteredEmpty:
      listView === "empty" &&
      base.kind === "empty" &&
      base.reason === "initial" &&
      activity.pagination === "none",
    library,
  });
  const noticeCopy = {
    allDedicated: { action: t("addNewBook"), message: t("allDedicated") },
    noBooks: { action: tBooks("firstBook.cta"), message: t("noBooks") },
  } satisfies Record<DedicationPickerNotice, PickerNoticeCopy>;

  function loadNextPage() {
    if (activity.canLoadMore) void books.fetchNextPage();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedBookId === null) return;
    router.push(`/books/${selectedBookId}/edit?focus=dedication&from=dedications`);
    onDone();
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <Input
        aria-label={t("searchLabel")}
        isClearable
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch("")}
        placeholder={t("searchPlaceholder")}
        value={search}
      />

      {notice === null ? (
        <div
          aria-busy={activity.update === "updating-criteria"}
          className={cn(
            "max-h-64 overflow-y-auto rounded-lg border border-border p-1 transition-opacity",
            activity.update === "updating-criteria" && "opacity-60",
          )}
        >
          <PickerList
            emptyLabel={t("empty")}
            errorLabel={t("loadError")}
            items={loaded ?? []}
            onRetry={() => void books.refetch()}
            onSelect={setSelectedBookId}
            retryLabel={tState("tryAgain")}
            selectAria={(title) => t("selectBookAria", { title })}
            selectedBookId={selectedBookId}
            view={listView}
          />
          {activity.pagination === "none" ? null : (
            <div className="flex flex-col gap-1.5 p-1.5">
              {activity.pagination === "error" ? (
                <p className="text-center text-xs break-words text-error" role="alert">
                  {tState("loadMoreError")}
                </p>
              ) : null}
              <Button
                className="w-full"
                loading={activity.pagination === "loading"}
                onClick={loadNextPage}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t("loadMore")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <PickerNoEntities
          action={{ href: BOOK_CREATE_PATH, icon: "plus", label: noticeCopy[notice].action }}
          message={noticeCopy[notice].message}
        />
      )}

      <DialogFooter>
        <Button onClick={onDone} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button disabled={selectedBookId === null} type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function PickerList({
  emptyLabel,
  errorLabel,
  items,
  onRetry,
  onSelect,
  retryLabel,
  selectAria,
  selectedBookId,
  view,
}: {
  emptyLabel: string;
  errorLabel: string;
  items: BookView[];
  onRetry: () => void;
  onSelect: (bookId: string) => void;
  retryLabel: string;
  selectAria: (title: string) => string;
  selectedBookId: null | string;
  view: PickerListView;
}) {
  if (view === "loading") {
    return (
      <div aria-busy className="flex flex-col gap-1" role="status">
        {Array.from({ length: PICKER_SKELETON_COUNT }, (_, index) => (
          <div className="flex items-center gap-3 px-2 py-2" key={index}>
            <Skeleton className="size-4 shrink-0 rounded-full" />
            <Skeleton className="aspect-[3/4] w-9 shrink-0 rounded-sm" />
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
      <div className="flex flex-col items-center gap-3 px-3 py-6 text-center" role="alert">
        <p className="text-sm break-words text-muted-foreground">{errorLabel}</p>
        <Button onClick={onRetry} size="sm" type="button" variant="secondary">
          <UiIcon name="refresh" size={14} />
          {retryLabel}
        </Button>
      </div>
    );
  }

  if (view === "empty") {
    return <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <RadioGroup onValueChange={onSelect} value={selectedBookId ?? ""}>
      {items.map((book) => (
        <Label
          className="cursor-pointer items-center gap-3 rounded-lg px-2 py-2 font-normal transition-colors hover:bg-secondary/60"
          htmlFor={`dedication-picker-${book.id}`}
          key={book.id}
        >
          <RadioGroupItem
            aria-label={selectAria(book.title)}
            id={`dedication-picker-${book.id}`}
            value={book.id}
          />
          <PickerCover alt={book.title} seed={book.id} src={book.cover?.urls.thumb} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium text-ink">{book.title}</span>
            <span className="truncate text-xs text-muted-foreground">
              {book.authors.map((author) => author.name).join(", ")}
            </span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}

function pickerListViewOf({ activity, base }: ResolvedContentState): PickerListView {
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
