"use client";

import type { BookView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  focusedElement,
  getBookGraphWorkspacePath,
  useRelationshipListAuthoring,
} from "@/features/character-relationships";
import { Link, useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type { BookCharactersContent, ModesToolbar } from "../model/book-characters-availability";
import type { CharactersViewMode } from "../model/characters-view-mode";
import type { BookRelationshipScope } from "./book-relationship-list";

import { CHARACTERS_VIEW } from "../model/characters-view-mode";
import { useBookCharactersAvailability } from "../model/use-book-characters-availability";
import { useCharactersViewMode } from "../model/use-characters-view-mode";
import { BookCharactersTab } from "./book-characters-tab";
import { BookContextGate } from "./book-context-gate";
import { BookRelationshipList } from "./book-relationship-list";
import { CharactersErrorState } from "./characters-error-state";
import { CharactersRosterSkeleton } from "./characters-roster-skeleton";
import { CharactersViewModes } from "./characters-view-modes";
import { useAddCharacterFlow } from "./use-add-character-flow";

type BookCharactersPanelProps = {
  book: BookView;
};

type PanelContentProps = {
  content: Exclude<BookCharactersContent, "openGraph">;
  list: ReactNode;
  onRetry: () => void;
  relationships: ReactNode;
};

type PanelToolbarProps = {
  canOpenMap: boolean;
  graphPath: string;
  onModeChange: (mode: CharactersViewMode) => void;
  toolbar: ModesToolbar;
  value: CharactersViewMode;
};

export function BookCharactersPanel({ book }: BookCharactersPanelProps) {
  return (
    <BookContextGate book={book} illustration="empty-characters">
      <BookCharactersPanelContent book={book} />
    </BookContextGate>
  );
}

function BookCharactersPanelContent({ book }: BookCharactersPanelProps) {
  const [mode, setMode] = useCharactersViewMode();
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const wasRelationshipsModeShown = useRef(false);
  const availability = useBookCharactersAvailability({ book, mode });
  const {
    canOpenMap,
    content,
    countError,
    creation,
    relationshipVisibility,
    retry,
    shouldResetMode,
    toolbar,
  } = availability;
  const addCharacter = useAddCharacterFlow({ book, fallbackFocusRef: addButtonRef });
  const scope: BookRelationshipScope = { bookId: book.id, kind: "book" };

  function returnFocusAfterDelete(event: Event) {
    event.preventDefault();
    panelRef.current?.focus({ preventScroll: true });
  }

  const authoring = useRelationshipListAuthoring({
    bookOptions: [{ id: book.id, title: book.title }],
    onDeleteCloseAutoFocus: returnFocusAfterDelete,
    scope,
  });
  const graphPath = getBookGraphWorkspacePath(book.id);

  useEffect(() => {
    if (content === "openGraph") router.replace(graphPath);
  }, [content, graphPath, router]);

  useEffect(() => {
    if (shouldResetMode) void setMode(null);
  }, [setMode, shouldResetMode]);

  useEffect(() => {
    if (content === "pending") return;
    const isModeTakenAway =
      wasRelationshipsModeShown.current && content === "list" && mode !== "list";
    wasRelationshipsModeShown.current = content === "relationships" && toolbar === "visible";
    if (!isModeTakenAway || focusedElement() !== null) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [content, mode, toolbar]);

  if (content === "openGraph") return null;

  return (
    <div className="flex flex-col gap-5 outline-none" ref={panelRef} tabIndex={-1}>
      <PanelToolbar
        canOpenMap={canOpenMap}
        graphPath={graphPath}
        onModeChange={(next) => void setMode(next)}
        toolbar={toolbar}
        value={content === "list" ? "list" : mode}
      />
      <PanelContent
        content={content}
        list={
          <BookCharactersTab
            addButtonRef={addButtonRef}
            book={book}
            countError={countError}
            onAdd={addCharacter.openDialog}
          />
        }
        onRetry={retry}
        relationships={
          <BookRelationshipList
            actions={authoring.actions}
            countError={countError}
            creation={creation}
            onAddCharacter={addCharacter.openDialog}
            onRetryAvailability={retry}
            scope={scope}
            visibility={relationshipVisibility}
          />
        }
      />
      {addCharacter.dialog}
      {authoring.dialogs}
    </div>
  );
}

function PanelContent({ content, list, onRetry, relationships }: PanelContentProps) {
  switch (content) {
    case "error":
      return <CharactersErrorState onRetry={onRetry} />;
    case "list":
      return list;
    case "pending":
      return <CharactersRosterSkeleton loadingAnnouncer="content" />;
    case "relationships":
      return relationships;
    default:
      return assertNever(content);
  }
}

function PanelToolbar({ canOpenMap, graphPath, onModeChange, toolbar, value }: PanelToolbarProps) {
  const t = useTranslations("characters.viewModes");

  switch (toolbar) {
    case "hidden":
      return null;
    case "pending":
      return <Skeleton aria-hidden className="h-10 w-full sm:w-64" />;
    case "visible":
      return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CharactersViewModes
            modes={CHARACTERS_VIEW.bookModes}
            onChange={onModeChange}
            value={value}
          />
          {canOpenMap ? (
            <Button asChild className="w-full sm:w-fit" size="card" variant="outline">
              <Link href={graphPath}>
                <UiIcon name="share" size={16} />
                {t("openGraph")}
                <UiIcon name="arrow-up-right" size={14} />
              </Link>
            </Button>
          ) : null}
        </div>
      );
    default:
      return assertNever(toolbar);
  }
}
