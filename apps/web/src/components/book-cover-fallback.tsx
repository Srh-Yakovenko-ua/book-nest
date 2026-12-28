import Image from "next/image";
import { Fragment } from "react";

import { BOOK_COVER_ART, pickBookCoverArt } from "@/lib/book-cover-art";
import { coverTitleScale, coverWordParts } from "@/lib/cover-title-scale";
import { cn } from "@/lib/utils";

const TITLE_TONE_CLASS = {
  ink: "text-cover-ink",
  paper: "text-cover-paper",
} as const;

const COMPOUND_WORD = /(\S+[-‐–—/]\S+)/u;

type BookCoverFallbackProps = {
  alt?: string;
  className?: string;
  "data-slot"?: string;
  seed: string;
  sizes: string;
  title?: string;
};

export function BookCoverFallback({
  alt = "",
  className,
  "data-slot": dataSlot = "book-cover-fallback",
  seed,
  sizes,
  title,
}: BookCoverFallbackProps) {
  const art = pickBookCoverArt(seed);
  const titleScale = coverTitleScale(title ?? "");

  return (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden bg-accent",
        title === undefined ? null : "@container",
        className,
      )}
      data-slot={dataSlot}
    >
      <Image
        alt={alt}
        className="absolute inset-0 size-full object-cover select-none"
        draggable={false}
        height={BOOK_COVER_ART.height}
        sizes={sizes}
        src={art.src}
        width={BOOK_COVER_ART.width}
      />
      {title === undefined ? null : (
        <span
          aria-hidden
          className="absolute inset-x-1/6 top-1/6 bottom-1/3 flex items-center text-cover-title"
          data-slot="book-cover-fallback-title"
        >
          <span
            className={cn(
              "line-clamp-4 w-full text-center font-heading font-semibold text-balance hyphens-none select-none",
              TITLE_TONE_CLASS[art.titleTone],
            )}
            style={coverTitleStyle(titleScale)}
          >
            {unbrokenTitle(title, titleScale)}
          </span>
        </span>
      )}
    </span>
  );
}

function coverTitleStyle(scale: number) {
  if (scale === 1) return undefined;
  return { fontSize: `calc(var(--text-cover-title) * ${scale.toFixed(3)})` };
}

function unbrokenTitle(title: string, scale: number) {
  if (!COMPOUND_WORD.test(title)) return title;
  return title
    .split(COMPOUND_WORD)
    .map((part, index) =>
      COMPOUND_WORD.test(part) ? (
        <Fragment key={index}>{unbrokenWord(part, scale)}</Fragment>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      ),
    );
}

function unbrokenWord(word: string, scale: number) {
  return coverWordParts(word, scale).map((part, index) => (
    <Fragment key={index}>
      {index === 0 ? null : <wbr />}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ));
}
