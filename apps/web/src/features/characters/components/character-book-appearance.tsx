"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { GitFork, Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormSection } from "@/features/books";
import {
  getCharacterFamilyTreePath,
  getCharacterGraphWorkspacePath,
} from "@/features/character-relationships";
import { Link } from "@/i18n/navigation";

import type { CharacterDetailsTarget } from "../model/character-routes";

import { isUnavailableContextError } from "../model/character-details-context";
import { CharacterBookAliasCard } from "./character-alias-card";
import { CharacterBookAttitudeCard } from "./character-attitude-card";
import { CharacterBookActionsMenu } from "./character-book-actions-menu";
import { CharacterBookCover } from "./character-book-cover";
import { CharacterBookProfileCard } from "./character-book-profile-card";
import { CharacterAboutSection } from "./character-book-section";
import { CharacterBooksRecovery } from "./character-books-recovery";
import { CharacterImpressionSection } from "./character-impression-section";
import { CharactersErrorState } from "./characters-error-state";
import { useRevealedCharacterDetails } from "./use-revealed-character-details";

type BookExploreProps = {
  bookId: string;
  characterId: string;
  onOpenTarget: (target: CharacterDetailsTarget) => void;
};

type CharacterBookAppearanceProps = {
  appearance: BookCharacterView;
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onBack: Nullable<() => void>;
  onOpenTarget: (target: CharacterDetailsTarget) => void;
  onUnlinked: () => void;
  renderNoteAction: (bookId: string) => ReactNode;
};

type CharacterBookProfileProps = Omit<
  CharacterBookAppearanceProps,
  "appearance" | "onUnlinked" | "renderNoteAction"
> & {
  bookId: string;
};

export function CharacterBookAppearance({
  appearance,
  onBack,
  onUnlinked,
  renderNoteAction,
  ...profileProps
}: CharacterBookAppearanceProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books");
  const headingId = useId();
  const { book } = appearance;

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-5">
      {onBack === null ? null : (
        <Button className="self-start" onClick={onBack} size="sm" variant="ghost">
          <UiIcon name="chevron-left" size={16} />
          {tBooks("back")}
        </Button>
      )}
      <header className="flex flex-wrap items-start gap-4">
        <CharacterBookCover className="w-14 sm:w-16" cover={book.cover} seed={book.id} />
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("hub.inThisBook")}
          </span>
          <h2
            className="self-start rounded-md font-heading text-xl leading-tight font-semibold break-words text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            data-book-appearance-heading=""
            id={headingId}
            tabIndex={-1}
          >
            {book.title}
          </h2>
          {book.series === null ? null : (
            <p className="text-sm text-muted-foreground">
              {book.series.partNumber === null
                ? book.series.name
                : t("seriesPart", { name: book.series.name, part: book.series.partNumber })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {renderNoteAction(appearance.bookId)}
          <Button asChild size="sm" variant="secondary">
            <Link href={`/books/${book.id}`}>
              <UiIcon name="external" size={14} />
              {tBooks("bookPage")}
            </Link>
          </Button>
          <CharacterBookActionsMenu
            bookId={appearance.bookId}
            characterId={profileProps.characterId}
            fallbackFocusRef={profileProps.fallbackFocusRef}
            onUnlinked={onUnlinked}
          />
        </div>
      </header>
      <CharacterBookProfile {...profileProps} bookId={appearance.bookId} onBack={onBack} />
    </article>
  );
}

function BookExplore({ bookId, characterId, onOpenTarget }: BookExploreProps) {
  const t = useTranslations("characters.page.hub.books.explore");

  return (
    <FormSection icon="sparkles" title={t("title")}>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => onOpenTarget({ factBookId: bookId, tab: "facts" })}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="note" size={14} />
          {t("facts")}
        </Button>
        <Button
          onClick={() => onOpenTarget({ relContext: bookId, tab: "relationships" })}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="users-round" size={14} />
          {t("relationships")}
        </Button>
        <Button
          onClick={() => onOpenTarget({ noteBook: bookId, tab: "notes" })}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="file-text" size={14} />
          {t("notes")}
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href={getCharacterGraphWorkspacePath({ bookId, characterId })}>
            <Network aria-hidden className="size-3.5" />
            {t("graph")}
          </Link>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href={getCharacterFamilyTreePath({ bookId, characterId })}>
            <GitFork aria-hidden className="size-3.5" />
            {t("tree")}
          </Link>
        </Button>
      </div>
    </FormSection>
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
  fallbackFocusRef,
  onBack,
  onOpenTarget,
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
      <CharacterBookProfileCard appearance={appearance} character={character} reveal={reveal} />
      <CharacterAboutSection appearance={appearance} reveal={reveal} showsBookDescription />
      <CharacterBookAliasCard appearance={appearance} character={character} reveal={reveal} />
      <CharacterBookAttitudeCard appearance={appearance} character={character} />
      <CharacterImpressionSection
        appearance={appearance}
        character={character}
        fallbackFocusRef={fallbackFocusRef}
        reveal={reveal}
      />
      <BookExplore bookId={bookId} characterId={characterId} onOpenTarget={onOpenTarget} />
    </div>
  );
}
