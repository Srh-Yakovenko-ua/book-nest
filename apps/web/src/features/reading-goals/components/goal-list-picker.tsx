"use client";

import type { CustomListCard, Nullable, ReadingGoalView } from "@app/shared";
import type { Ref, RefObject } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { BOOK_CREATE_PATH, useLibraryPresence } from "@/features/books";
import { useLists } from "@/features/lists";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { toContentRequest } from "@/lib/content-state";
import { cn } from "@/lib/utils";

import type { GoalListChoice } from "../model/goal-list-choice";
import type { GoalListPickerContent } from "../model/goal-list-picker-content";

import { listGoalQueryOptions } from "../api/use-list-goal";
import { resolveGoalListChoice } from "../model/goal-list-choice";
import {
  goalListPickerParams,
  resolveGoalListPickerContent,
} from "../model/goal-list-picker-content";

const GOAL_LIST_PICKER = {
  searchMaxLength: 100,
  skeletonCount: 4,
} as const;

type GoalListPickerProps = {
  onChoose: (choice: GoalListChoice) => void;
  onOpenChange: (open: boolean) => void;
  onSearchChange: (search: string) => void;
  open: boolean;
  openerRef: RefObject<HTMLButtonElement | null>;
  returnListId: Nullable<string>;
  search: string;
};

export function GoalListPicker({
  onChoose,
  onOpenChange,
  onSearchChange,
  open,
  openerRef,
  returnListId,
  search,
}: GoalListPickerProps) {
  const t = useTranslations("goals.picker");
  const queryClient = useQueryClient();
  const [pendingListId, setPendingListId] = useState<Nullable<string>>(null);
  const returnOptionRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  function focusReturnTarget(event: Event) {
    event.preventDefault();
    if (returnListId === null) return;
    const dialogSurface = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    (returnOptionRef.current ?? searchInputRef.current ?? dialogSurface)?.focus();
  }

  async function choose(list: CustomListCard) {
    if (pendingListId !== null) return;
    setPendingListId(list.id);

    const scope = captureSession();
    let goal: Nullable<ReadingGoalView>;
    try {
      goal = await queryClient.fetchQuery({ ...listGoalQueryOptions(list.id), staleTime: 0 });
    } catch {
      setPendingListId(null);
      if (isCurrentSession(scope)) toast.error(t("lookupError"));
      return;
    }

    setPendingListId(null);
    onChoose(resolveGoalListChoice({ goal, list }));
  }

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (pendingListId !== null) return;
        onOpenChange(nextOpen);
      }}
      open={open}
    >
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current?.focus();
        }}
        onOpenAutoFocus={focusReturnTarget}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <PickerBody
          onChoose={(list) => void choose(list)}
          onSearchChange={onSearchChange}
          pendingListId={pendingListId}
          returnListId={returnListId}
          returnOptionRef={returnOptionRef}
          search={search}
          searchInputRef={searchInputRef}
        />
      </DialogContent>
    </Dialog>
  );
}

function ListOption({
  list,
  onChoose,
  pendingListId,
  ref,
}: {
  list: CustomListCard;
  onChoose: (list: CustomListCard) => void;
  pendingListId: Nullable<string>;
  ref?: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("goals.picker");
  const isPending = pendingListId === list.id;
  const isBlocked = pendingListId !== null && !isPending;

  return (
    <li>
      <button
        aria-busy={isPending}
        aria-disabled={pendingListId !== null}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left transition-colors hover:border-accent-border hover:bg-secondary/50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-disabled:cursor-wait",
          isPending && "border-primary bg-secondary/40",
          isBlocked && "opacity-60",
        )}
        onClick={() => onChoose(list)}
        ref={ref}
        type="button"
      >
        <UiIcon aria-hidden className="shrink-0 text-primary/70" name="list" size={18} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-sm font-medium break-words text-ink">{list.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("bookCount", { count: list.bookCount })}
          </span>
        </span>
        {isPending ? (
          <Spinner className="text-muted-foreground" />
        ) : (
          <UiIcon
            aria-hidden
            className="shrink-0 text-muted-foreground"
            name="chevron-right"
            size={16}
          />
        )}
      </button>
    </li>
  );
}

function PickerBody({
  onChoose,
  onSearchChange,
  pendingListId,
  returnListId,
  returnOptionRef,
  search,
  searchInputRef,
}: {
  onChoose: (list: CustomListCard) => void;
  onSearchChange: (search: string) => void;
  pendingListId: Nullable<string>;
  returnListId: Nullable<string>;
  returnOptionRef: RefObject<HTMLButtonElement | null>;
  search: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
}) {
  const t = useTranslations("goals.picker");
  const tCommon = useTranslations("common");
  const lists = useLists(goalListPickerParams(search));

  const content = resolveGoalListPickerContent({
    lists: lists.data?.pages.flatMap((page) => page.items),
    pageCount: lists.data?.pages.length,
    request: toContentRequest(lists),
    search,
  });

  function loadNextPage() {
    if (content.kind !== "lists" || !content.canLoadMore) return;
    void lists.fetchNextPage();
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {content.kind === "no-lists" ? null : (
        <DebouncedSearchInput
          clearLabel={tCommon("clear")}
          inputRef={searchInputRef}
          label={t("search")}
          maxLength={GOAL_LIST_PICKER.searchMaxLength}
          onClear={() => onSearchChange("")}
          onSearch={onSearchChange}
          placeholder={t("searchPlaceholder")}
          value={search}
        />
      )}
      <p className="sr-only" role="status">
        {pendingListId === null ? "" : t("checking")}
      </p>
      <div
        aria-busy={lists.isPlaceholderData}
        className="-mx-2 max-h-[min(24rem,55dvh)] overflow-y-auto overscroll-contain px-2"
      >
        <PickerResults
          content={content}
          onChoose={onChoose}
          onLoadMore={loadNextPage}
          onRetry={() => void lists.refetch()}
          pendingListId={pendingListId}
          returnListId={returnListId}
          returnOptionRef={returnOptionRef}
        />
      </div>
    </div>
  );
}

function PickerNoLists() {
  const t = useTranslations("goals.picker");
  const tBooks = useTranslations("books");
  const library = useLibraryPresence();
  const hasNoLibraryBooks = library.kind === "ready" && library.total === 0;

  return (
    <div className="flex flex-col items-center gap-3 px-3 py-6 text-center">
      <p className="font-sans text-base font-semibold text-ink">{t("emptyTitle")}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {hasNoLibraryBooks ? t("emptyNoBooksDescription") : t("emptyDescription")}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2 max-sm:gap-y-3">
        {hasNoLibraryBooks ? (
          <Button asChild size="card">
            <Link href={BOOK_CREATE_PATH}>
              <UiIcon name="plus" size={16} />
              {tBooks("firstBook.cta")}
            </Link>
          </Button>
        ) : null}
        <Button asChild size="card" variant="secondary">
          <Link href="/lists">
            <UiIcon name="list" size={16} />
            {t("toLists")}
          </Link>
        </Button>
      </div>
    </div>
  );
}

function PickerResults({
  content,
  onChoose,
  onLoadMore,
  onRetry,
  pendingListId,
  returnListId,
  returnOptionRef,
}: {
  content: GoalListPickerContent;
  onChoose: (list: CustomListCard) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  pendingListId: Nullable<string>;
  returnListId: Nullable<string>;
  returnOptionRef: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations("goals.picker");

  switch (content.kind) {
    case "error":
      return (
        <div className="flex flex-col items-center gap-3 px-3 py-6 text-center" role="alert">
          <p className="text-sm text-error">{t("loadError")}</p>
          <Button onClick={onRetry} size="sm" variant="secondary">
            <UiIcon name="refresh" size={14} />
            {t("retry")}
          </Button>
        </div>
      );
    case "lists":
      return (
        <>
          <ul aria-label={t("results")} className="flex flex-col gap-1">
            {content.lists.map((list) => (
              <ListOption
                key={list.id}
                list={list}
                onChoose={onChoose}
                pendingListId={pendingListId}
                ref={list.id === returnListId ? returnOptionRef : undefined}
              />
            ))}
          </ul>
          <InfiniteScrollFooter
            autoLoad={content.canLoadMore}
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={content.footer}
          />
        </>
      );
    case "loading":
      return (
        <output aria-busy="true" aria-label={t("loading")} className="flex flex-col gap-1">
          {Array.from({ length: GOAL_LIST_PICKER.skeletonCount }, (_, index) => (
            <div className="flex items-center gap-3 px-3 py-2.5" key={index}>
              <Skeleton className="size-4.5 shrink-0 rounded-md" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-2/3 rounded-md" />
                <Skeleton className="h-3 w-1/4 rounded-md" />
              </div>
            </div>
          ))}
        </output>
      );
    case "no-lists":
      return <PickerNoLists />;
    case "no-matches":
      return (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground" role="status">
          {t("noMatches")}
        </p>
      );
    default:
      return assertNever(content);
  }
}
