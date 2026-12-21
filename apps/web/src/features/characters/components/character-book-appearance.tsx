"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterScopedTab } from "../model/character-routes";

import { isUnavailableContextError } from "../model/character-details-context";
import { useCharacterBookSeriesLabel } from "../model/use-character-book-series-label";
import { CharacterBookAliasCard } from "./character-alias-card";
import { CharacterBookAttitudeCard } from "./character-attitude-card";
import { CharacterBookActionsMenu } from "./character-book-actions-menu";
import { CharacterBookCover } from "./character-book-cover";
import { CharacterBookExplore } from "./character-book-explore";
import { CharacterBookProfileCard } from "./character-book-profile-card";
import { CharacterAboutSection } from "./character-book-section";
import { CharacterBooksRecovery } from "./character-books-recovery";
import { CharacterImpressionSection } from "./character-impression-section";
import { CharactersErrorState } from "./characters-error-state";
import { useRevealedCharacterDetails } from "./use-revealed-character-details";

type CharacterBookAppearanceProps = {
  appearance: BookCharacterView;
  bookSwitcher: ReactNode;
  characterId: string;
  characterName: string;
  exploreSummary: CharacterExploreSummaryQuery;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onBack: Nullable<() => void>;
  onOpenBookContent: (content: { bookId: string; tab: CharacterScopedTab }) => void;
  onUnlinked: () => void;
};

type CharacterBookProfileProps = Omit<
  CharacterBookAppearanceProps,
  "appearance" | "bookSwitcher" | "characterName" | "onUnlinked"
> & {
  bookId: string;
};

export function CharacterBookAppearance({
  appearance,
  bookSwitcher,
  characterName,
  onBack,
  onUnlinked,
  ...profileProps
}: CharacterBookAppearanceProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const seriesLabelOf = useCharacterBookSeriesLabel();
  const headingId = useId();
  const { book } = appearance;
  const seriesLabel = seriesLabelOf(book.series);
  const bookHref = `/books/${book.id}`;

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-5">
      {onBack === null ? null : (
        <Button className="self-start" onClick={onBack} size="sm" variant="ghost">
          <UiIcon name="chevron-left" size={16} />
          {tBooks("back")}
        </Button>
      )}
      <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-detail-block md:p-6">
        <div className="flex items-start gap-3 sm:gap-4">
          <Link
            aria-label={t("openBook", { title: book.title })}
            className="shrink-0 cursor-pointer rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            href={bookHref}
          >
            <CharacterBookCover className="w-16 sm:w-20" cover={book.cover} seed={book.id} />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {tBooks("characterInBook")}
            </span>
            <h2
              className="self-start rounded-md font-heading text-xl leading-tight font-semibold break-words text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              data-book-appearance-heading=""
              id={headingId}
              tabIndex={-1}
            >
              <Link
                className="cursor-pointer rounded-sm transition-colors outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                href={bookHref}
              >
                {book.title}
              </Link>
            </h2>
            {seriesLabel === null ? null : (
              <p className="text-sm break-words text-muted-foreground">{seriesLabel}</p>
            )}
          </div>
          <CharacterBookActionsMenu
            fallbackFocusRef={profileProps.fallbackFocusRef}
            onUnlinked={onUnlinked}
            target={{
              bookId: appearance.bookId,
              bookTitle: book.title,
              characterId: profileProps.characterId,
              characterName,
            }}
          />
        </div>
        {bookSwitcher}
      </header>
      <CharacterBookProfile
        {...profileProps}
        bookId={appearance.bookId}
        key={appearance.bookId}
        onBack={onBack}
      />
    </article>
  );
}

function BookProfileSkeleton() {
  const t = useTranslations("common");

  return (
    <div aria-busy className="flex flex-col gap-6" role="status">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
    </div>
  );
}

function CharacterBookProfile({
  bookId,
  characterId,
  exploreSummary,
  fallbackFocusRef,
  onBack,
  onOpenBookContent,
}: CharacterBookProfileProps) {
  const [container, setContainer] = useState<Nullable<HTMLElement>>(null);
  const { announcement, details, reveal } = useRevealedCharacterDetails({
    characterId,
    contextBookId: bookId,
    focusContainer: container,
  });

  if (details.isPending) return <BookProfileSkeleton />;

  if (isUnavailableContextError(details.error)) return <CharacterBooksRecovery onBack={onBack} />;

  if (details.isLoadingError) {
    return (
      <CharactersErrorState
        isRetrying={details.isFetching}
        onRetry={() => void details.refetch()}
      />
    );
  }

  const character = details.data;
  const appearance = character.appearances.find((entry) => entry.bookId === bookId);

  if (appearance === undefined) return <CharacterBooksRecovery onBack={onBack} />;

  return (
    <div className="flex flex-col gap-6" ref={setContainer}>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <RefetchErrorBanner
        state={
          details.isRefetchError
            ? { isRetrying: details.isRefetching, onRetry: () => void details.refetch() }
            : null
        }
      />
      <CharacterBookExplore
        bookId={bookId}
        fallbackFocusRef={fallbackFocusRef}
        onOpenBookContent={onOpenBookContent}
        summary={exploreSummary}
      />
      <CharacterBookProfileCard appearance={appearance} character={character} reveal={reveal} />
      <CharacterAboutSection appearance={appearance} reveal={reveal} />
      <CharacterBookAliasCard appearance={appearance} character={character} reveal={reveal} />
      <CharacterBookAttitudeCard appearance={appearance} character={character} />
      <CharacterImpressionSection
        appearance={appearance}
        character={character}
        fallbackFocusRef={fallbackFocusRef}
        reveal={reveal}
      />
    </div>
  );
}
