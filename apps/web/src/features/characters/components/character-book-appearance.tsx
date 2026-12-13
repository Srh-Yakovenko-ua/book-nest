"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterScopedTab } from "../model/character-routes";

import { isUnavailableContextError } from "../model/character-details-context";
import { getCharacterEditPath } from "../model/character-routes";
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
  exploreSummary: CharacterExploreSummaryQuery;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onBack: Nullable<() => void>;
  onOpenBookContent: (content: { bookId: string; tab: CharacterScopedTab }) => void;
  onUnlinked: () => void;
  renderAddMenu: (appearance: BookCharacterView) => ReactNode;
};

type CharacterBookProfileProps = Omit<
  CharacterBookAppearanceProps,
  "appearance" | "bookSwitcher" | "onUnlinked" | "renderAddMenu"
> & {
  bookId: string;
};

export function CharacterBookAppearance({
  appearance,
  bookSwitcher,
  onBack,
  onUnlinked,
  renderAddMenu,
  ...profileProps
}: CharacterBookAppearanceProps) {
  const tBooks = useTranslations("characters.page.hub.books");
  const seriesLabelOf = useCharacterBookSeriesLabel();
  const headingId = useId();
  const { book } = appearance;
  const seriesLabel = seriesLabelOf(book.series);
  const editPath = getCharacterEditPath({ bookId: book.id, characterId: profileProps.characterId });

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-5">
      {onBack === null ? null : (
        <Button className="self-start" onClick={onBack} size="sm" variant="ghost">
          <UiIcon name="chevron-left" size={16} />
          {tBooks("back")}
        </Button>
      )}
      <header className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-detail-block md:p-6">
        <div className="flex items-start gap-4">
          <CharacterBookCover className="w-14 shrink-0 sm:w-16" cover={book.cover} seed={book.id} />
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
              {book.title}
            </h2>
            {seriesLabel === null ? null : (
              <p className="text-sm break-words text-muted-foreground">{seriesLabel}</p>
            )}
          </div>
        </div>
        {bookSwitcher}
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild className="w-full sm:w-auto">
            <Link href={editPath}>
              <UiIcon name="edit" size={16} />
              {tBooks("actions.edit")}
            </Link>
          </Button>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {renderAddMenu(appearance)}
            <div className="flex items-center gap-2">
              <Button asChild className="px-0 sm:px-2.5" variant="link">
                <Link href={`/books/${book.id}`}>
                  {tBooks("bookPage")}
                  <UiIcon name="chevron-right" size={16} />
                </Link>
              </Button>
              <CharacterBookActionsMenu
                bookId={appearance.bookId}
                characterId={profileProps.characterId}
                fallbackFocusRef={profileProps.fallbackFocusRef}
                onUnlinked={onUnlinked}
              />
            </div>
          </div>
        </div>
      </header>
      <CharacterBookProfile {...profileProps} bookId={appearance.bookId} onBack={onBack} />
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
  const { details, reveal } = useRevealedCharacterDetails({
    characterId,
    contextBookId: bookId,
    focusContainer: container,
  });

  if (details.isPending) return <BookProfileSkeleton />;

  if (details.isError) {
    if (isUnavailableContextError(details.error)) return <CharacterBooksRecovery onBack={onBack} />;
    return <CharactersErrorState onRetry={() => void details.refetch()} />;
  }

  const character = details.data;
  const appearance = character.appearances.find((entry) => entry.bookId === bookId);

  if (appearance === undefined) return <CharacterBooksRecovery onBack={onBack} />;

  return (
    <div className="flex flex-col gap-6" ref={setContainer}>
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
