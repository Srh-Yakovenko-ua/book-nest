"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { Link } from "@/i18n/navigation";

import type { useCheckCreatedBook } from "../api/use-create-book";

export type UnconfirmedBook = { isReviewed: boolean; title: string };

type CreatedBookCheckProps = {
  check: ReturnType<typeof useCheckCreatedBook>;
  onReview: (reviewed: UnconfirmedBook) => void;
  unconfirmed: Nullable<UnconfirmedBook>;
};

export function CreatedBookCheck({ check, onReview, unconfirmed }: CreatedBookCheckProps) {
  const tFilters = useTranslations("common.filters");

  return (
    <UnknownOutcomeNotice state={noticeState({ check, onReview, unconfirmed })}>
      {check.data === undefined ? null : (
        <FoundBooks books={check.data} emptyLabel={tFilters("noResults")} />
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
  onReview,
  unconfirmed,
}: CreatedBookCheckProps): Nullable<UnknownOutcomeState> {
  if (unconfirmed === null) return null;
  if (check.isPending) return { kind: "checking" };
  return {
    hasCheckFailed: check.isError,
    kind: "unresolved",
    onCheck: () => {
      onReview({ isReviewed: true, title: unconfirmed.title });
      check.mutate(unconfirmed.title);
    },
  };
}
