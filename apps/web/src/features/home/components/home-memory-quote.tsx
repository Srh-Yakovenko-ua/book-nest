"use client";

import type { QuoteView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useRecordImpressionWhenVisible } from "@/features/notes";
import { QuoteFullViewDialog, useQuoteFullView, useUpdateQuote } from "@/features/quotes";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useHomeMemoryReveal } from "../hooks/use-home-memory-reveal";
import { useQuoteMemoryImpressions } from "../hooks/use-quote-memory-impressions";
import { homeBookHref } from "../model/home-library-links";
import { HomeMemoryBookLine, HomeMemoryFooter } from "./home-memory-details";
import { HomeMemoryFavoriteToggle } from "./home-memory-favorite-toggle";
import { HomeMemoryFrame } from "./home-memory-frame";
import { HomeMemorySpoiler, HomeMemorySpoilerHide } from "./home-memory-spoiler";

export function HomeMemoryQuote({ notice, quote }: { notice: ReactNode; quote: QuoteView }) {
  const tFavorite = useTranslations("quotes.favorite");
  const tSpoiler = useTranslations("common.spoiler");
  const { announcement, focusWhenToggled, hide, reveal, visibility } = useHomeMemoryReveal({
    isSpoiler: quote.isSpoiler,
    version: JSON.stringify([quote.text, quote.comment, quote.chapter]),
  });
  const updateQuote = useUpdateQuote();
  const fullView = useQuoteFullView();
  const recordImpression = useQuoteMemoryImpressions();
  const isHidden = visibility === "hidden";

  function toggleFavorite() {
    if (updateQuote.isPending) return;
    updateQuote.mutate(
      { bookId: quote.bookId, input: { isFavorite: !quote.isFavorite }, quoteId: quote.id },
      {
        onError: () => toast.error(tFavorite("error")),
        onSuccess: (updated) =>
          linkSavedToast({
            toastId: toast.success(updated.isFavorite ? tFavorite("added") : tFavorite("removed")),
            write: updated,
          }),
      },
    );
  }

  return (
    <HomeMemoryFrame
      action={
        isHidden ? null : (
          <HomeMemoryFavoriteToggle
            isFavorite={quote.isFavorite}
            isPending={updateQuote.isPending}
            onToggle={toggleFavorite}
          />
        )
      }
    >
      {notice}
      {isHidden ? (
        <HomeMemorySpoiler
          buttonRef={focusWhenToggled}
          label={tSpoiler("showQuote")}
          onClick={reveal}
        />
      ) : (
        <QuoteMemoryText quote={quote} recordImpression={recordImpression} />
      )}

      <HomeMemoryBookLine
        authors={quote.book.firstAuthorName}
        bookId={quote.bookId}
        bookTitle={quote.book.title}
        chapter={isHidden ? null : quote.chapter}
        page={isHidden ? null : quote.page}
      />

      <HomeMemoryFooter
        createdAt={quote.createdAt}
        hideAction={
          visibility === "revealed" ? (
            <HomeMemorySpoilerHide
              buttonRef={focusWhenToggled}
              label={tSpoiler("hideQuote")}
              onClick={hide}
            />
          ) : null
        }
        onOpenFull={isHidden ? null : fullView.openFrom}
      />

      <p className="sr-only" role="status">
        {announcement}
      </p>

      <QuoteFullViewDialog
        bookHref={homeBookHref(quote.bookId)}
        onOpenChange={fullView.onOpenChange}
        open={fullView.isOpen}
        quote={quote}
        triggerRef={fullView.triggerRef}
      />
    </HomeMemoryFrame>
  );
}

function QuoteMemoryText({
  quote,
  recordImpression,
}: {
  quote: QuoteView;
  recordImpression: (quoteId: string) => void;
}) {
  const t = useTranslations("home.memory");
  const textRef = useRecordImpressionWhenVisible<HTMLQuoteElement>({
    impressionKey: quote.id,
    recordImpression,
  });

  return (
    <blockquote
      className="line-clamp-4 border-l-2 border-primary/40 pl-3 font-heading text-base leading-relaxed wrap-anywhere whitespace-pre-line text-ink italic"
      ref={textRef}
    >
      {t("quoteText", { text: quote.text })}
    </blockquote>
  );
}
