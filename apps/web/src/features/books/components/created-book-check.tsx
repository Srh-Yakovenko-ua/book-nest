"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { RepeatCreateAction } from "@/components/repeat-create-action";
import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { Link } from "@/i18n/navigation";

import type { useCheckCreatedBook } from "../api/use-create-book";

type CreatedBookCheckProps = {
  check: ReturnType<typeof useCheckCreatedBook>;
  isRepeatDisabled: boolean;
  onRepeat: () => void;
  unconfirmedTitle: Nullable<string>;
};

export function CreatedBookCheck({
  check,
  isRepeatDisabled,
  onRepeat,
  unconfirmedTitle,
}: CreatedBookCheckProps) {
  const tFilters = useTranslations("common.filters");

  return (
    <UnknownOutcomeNotice state={noticeState({ check, unconfirmedTitle })}>
      {check.data === undefined ? null : (
        <>
          <FoundBooks books={check.data} emptyLabel={tFilters("noResults")} />
          <RepeatCreateAction disabled={isRepeatDisabled} onConfirm={onRepeat} />
        </>
      )}
    </UnknownOutcomeNotice>
  );
}

function FoundBooks({ books, emptyLabel }: { books: readonly BookView[]; emptyLabel: string }) {
  if (books.length === 0) return <p className="text-muted-foreground">{emptyLabel}</p>;

  return (
    <ul className="flex w-full flex-col gap-1">
      {books.map((book) => (
        <li key={book.id}>
          <Link
            className="line-clamp-1 break-words text-foreground underline underline-offset-4"
            href={`/books/${book.id}`}
          >
            {book.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function noticeState({
  check,
  unconfirmedTitle,
}: Pick<CreatedBookCheckProps, "check" | "unconfirmedTitle">): Nullable<UnknownOutcomeState> {
  if (unconfirmedTitle === null) return null;
  if (check.isPending) return { kind: "checking" };
  return {
    hasCheckFailed: check.isError,
    kind: "unresolved",
    onCheck: () => check.mutate(unconfirmedTitle),
  };
}
