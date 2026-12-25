"use client";

import type { SeriesBookView, SeriesDetailsView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import type {
  RelationshipListAuthoringActions,
  RelationshipScope,
} from "@/features/character-relationships";
import type { CharactersViewMode } from "@/features/characters";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  RelationshipGraph,
  RelationshipList,
  useRelationshipListAuthoring,
} from "@/features/character-relationships";
import {
  CharactersErrorState,
  CharactersViewModes,
  useCharactersViewMode,
} from "@/features/characters";
import { assertNever } from "@/lib/assert-never";

import { seriesBooksAsOf, seriesContextBooks } from "../model/series-characters-query";
import { useSeriesCharactersContext } from "../model/use-series-characters-context";
import { SeriesCastList } from "./series-cast-list";
import { SeriesCharactersContextSelect } from "./series-characters-context-select";
import { SeriesContextConsentDialog } from "./series-context-consent-dialog";

type SeriesCharactersTabProps = {
  details: SeriesDetailsView;
  onAddBook: () => void;
};

type SeriesCharactersViewProps = {
  books: readonly SeriesBookView[];
  contextBook: SeriesBookView;
  seriesId: string;
  view: CharactersViewMode;
};

type SeriesRelationshipScope = Extract<RelationshipScope, { kind: "series" }> & {
  contextBookId: string;
};

export function SeriesCharactersTab({ details, onAddBook }: SeriesCharactersTabProps) {
  const t = useTranslations("series.details");
  const books = seriesContextBooks(details.books);
  const { choice, context } = useSeriesCharactersContext({ books, seriesId: details.id });
  const [view, setView] = useCharactersViewMode();
  const selectTriggerRef = useRef<HTMLButtonElement>(null);
  const isChooserFocusPending = useRef(false);

  useEffect(() => {
    if (!isChooserFocusPending.current) return;
    const trigger = selectTriggerRef.current;
    if (trigger === null) return;
    isChooserFocusPending.current = false;
    trigger.focus();
  });

  function focusChooser() {
    selectTriggerRef.current?.focus();
  }

  function returnToProtected() {
    isChooserFocusPending.current = true;
    choice.returnToProtected();
  }

  function renderWithChooser({ body, toolbar }: { body: ReactNode; toolbar?: ReactNode }) {
    return (
      <div className="flex flex-col gap-5">
        {toolbar}
        <SeriesCharactersContextSelect
          books={books}
          onChange={choice.select}
          triggerRef={selectTriggerRef}
          value={choice.selectedBookId}
        />
        {body}
        <SeriesContextConsentDialog
          book={choice.opening}
          onCancel={choice.cancelOpening}
          onConfirm={choice.confirmOpening}
        />
      </div>
    );
  }

  switch (context.kind) {
    case "choose":
      return renderWithChooser({ body: null });
    case "empty":
      return <SeriesCharactersNoBooks onAddBook={onAddBook} />;
    case "error":
      return (
        <CharactersErrorState description={t("characters.context.error")} onRetry={context.retry} />
      );
    case "locked":
      return renderWithChooser({
        body: (
          <SeriesUnavailableContext
            onChooseBook={focusChooser}
            onOpen={() => choice.requestOpening(context.book)}
          />
        ),
      });
    case "pending":
      return <SeriesCharactersPending />;
    case "ready":
      return renderWithChooser({
        body: (
          <>
            {context.access === "opened" ? (
              <SeriesOpenContextNotice book={context.book} onReturn={returnToProtected} />
            ) : null}
            <SeriesCharactersView
              books={books}
              contextBook={context.book}
              key={`${context.book.id}:${context.access}`}
              seriesId={details.id}
              view={view}
            />
          </>
        ),
        toolbar: <CharactersViewModes onChange={(mode) => void setView(mode)} value={view} />,
      });
    default:
      return assertNever(context);
  }
}

function renderView({
  actions,
  scope,
  view,
}: {
  actions: RelationshipListAuthoringActions;
  scope: SeriesRelationshipScope;
  view: CharactersViewMode;
}): ReactNode {
  switch (view) {
    case "graph":
      return (
        <RelationshipGraph onDelete={actions.onDelete} onEdit={actions.onEdit} scope={scope} />
      );
    case "list":
      return <SeriesCastList contextBookId={scope.contextBookId} seriesId={scope.seriesId} />;
    case "relationships":
      return <RelationshipList scope={scope} {...actions} />;
    default:
      return assertNever(view);
  }
}

function SeriesCharactersNoBooks({ onAddBook }: { onAddBook: () => void }) {
  const t = useTranslations("series.details");

  const state: EmptyStateEntry = {
    desc: t("characters.noBooks.description"),
    illu: "empty-series",
    primary: { icon: "plus", label: t("booksEmpty.action") },
    title: t("characters.noBooks.title"),
  };

  return <EmptyState onPrimary={onAddBook} place="section" state={state} />;
}

function SeriesCharactersPending() {
  const t = useTranslations("series.details.characters.context");

  return (
    <div aria-busy className="flex flex-col gap-5" role="status">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="h-10 w-full sm:w-80" />
      <Skeleton className="h-10 w-full sm:max-w-md" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

function SeriesCharactersView({ books, contextBook, seriesId, view }: SeriesCharactersViewProps) {
  const scope: SeriesRelationshipScope = {
    contextBookId: contextBook.id,
    kind: "series",
    seriesId,
  };
  const authoring = useRelationshipListAuthoring({
    bookOptions: seriesBooksAsOf({ books, contextBook }),
    createBookOptions: books,
    scope,
  });

  return (
    <>
      {renderView({ actions: authoring.actions, scope, view })}
      {authoring.dialogs}
    </>
  );
}

function SeriesOpenContextNotice({
  book,
  onReturn,
}: {
  book: SeriesBookView;
  onReturn: () => void;
}) {
  const t = useTranslations("common.spoiler.widerContext");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-secondary/30 p-3">
      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-icon">
        <UiIcon name="eye" size={14} />
      </span>
      <p className="min-w-0 flex-1 basis-40 text-sm wrap-anywhere text-ink" role="status">
        {t("active", { book: book.title })}
      </p>
      <Button className="h-11 sm:h-8" onClick={onReturn} variant="secondary">
        <UiIcon name="eye-off" size={16} />
        {t("returnProtected")}
      </Button>
    </div>
  );
}

function SeriesUnavailableContext({
  onChooseBook,
  onOpen,
}: {
  onChooseBook: () => void;
  onOpen: () => void;
}) {
  const t = useTranslations("common.spoiler.widerContext");
  const tHelp = useTranslations("settings.spoilerProtection.help");

  const state: EmptyStateEntry = {
    desc: tHelp("sources"),
    illu: "empty-characters",
    primary: { icon: "eye", label: t("confirm") },
    secondary: { icon: "book", label: t("chooseBook") },
    title: t("unavailable"),
  };

  return <EmptyState onPrimary={onOpen} onSecondary={onChooseBook} place="section" state={state} />;
}
