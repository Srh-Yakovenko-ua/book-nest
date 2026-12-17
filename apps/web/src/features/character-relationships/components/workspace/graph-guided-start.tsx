"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";

import { Illustration } from "@/components/illustration";
import { Skeleton } from "@/components/ui/skeleton";
import { toCharacterBookContext, useBookCharacterSummary } from "@/features/characters";
import { cn } from "@/lib/utils";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";
import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphWorkspaceMessage } from "./graph-workspace-message";

const GUIDED_START_LAYOUT = {
  body: "flex flex-col items-center gap-6 text-center @2xl/guided-start:flex-row @2xl/guided-start:gap-8 @2xl/guided-start:text-left",
  container: "@container/guided-start w-full",
  frame:
    "mx-auto w-full max-w-4xl rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6 @2xl/guided-start:p-8",
  illustration: "h-40 shrink-0 @2xl/guided-start:h-56",
  picker: "mt-5 w-full",
  text: "flex w-full min-w-0 flex-col @2xl/guided-start:flex-1",
} as const;

type GraphGuidedStartPickerFocus = {
  isRequested: boolean;
  onFocused: () => void;
};

type GraphGuidedStartProps = {
  book: BookView;
  onChoose: (characterId: string) => void;
  pickerFocus: GraphGuidedStartPickerFocus;
  view: GraphGuidedStartView;
};

type GraphGuidedStartView = "person" | "tree";

export function GraphGuidedStart({ book, onChoose, pickerFocus, view }: GraphGuidedStartProps) {
  const t = useTranslations("relationships.workspace.guided");
  const tScope = useTranslations("relationships.workspace.states.readingScope");
  const bookContext = toCharacterBookContext(book);
  const summary = useBookCharacterSummary(book.id, bookContext);

  if (summary.data === undefined) {
    return summary.isError ? (
      <GraphWorkspaceMessage
        action={{ label: t("retry"), onClick: () => void summary.refetch() }}
        description={t("errorDescription")}
        title={t("errorTitle")}
      />
    ) : (
      <GuidedStartLoading />
    );
  }

  if (summary.data.totalVisibleCharacters === 0) {
    const isReadingScoped = bookContext.contextBookId !== undefined;
    return (
      <GraphWorkspaceMessage
        description={isReadingScoped ? tScope("description") : t("noCharactersDescription")}
        link={{ href: getBookCharactersListPath(book.id), label: t("toCharacters") }}
        title={isReadingScoped ? tScope("title") : t("noCharactersTitle")}
      />
    );
  }

  return (
    <GuidedStartCard bookId={book.id} onChoose={onChoose} pickerFocus={pickerFocus} view={view} />
  );
}

function GuidedStartCard({
  bookId,
  onChoose,
  pickerFocus,
  view,
}: {
  bookId: string;
  onChoose: (characterId: string) => void;
  pickerFocus: GraphGuidedStartPickerFocus;
  view: GraphGuidedStartView;
}) {
  const t = useTranslations("relationships.workspace");
  const titleId = useId();
  const descriptionId = useId();
  const pickerId = useId();
  const pickerRef = useRef<Nullable<HTMLButtonElement>>(null);
  const { isRequested, onFocused } = pickerFocus;

  useEffect(() => {
    if (!isRequested) return;
    pickerRef.current?.focus();
    onFocused();
  }, [isRequested, onFocused]);

  return (
    <div className={GUIDED_START_LAYOUT.container}>
      <section aria-labelledby={titleId} className={GUIDED_START_LAYOUT.frame}>
        <div className={GUIDED_START_LAYOUT.body}>
          <Illustration
            className={GUIDED_START_LAYOUT.illustration}
            name="character-relationships/connection"
            size="sm"
          />
          <div className={GUIDED_START_LAYOUT.text}>
            <h2 className="font-heading text-2xl font-medium text-ink" id={titleId}>
              {t("guided.start.title")}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground" id={descriptionId}>
              {t(`guided.start.description.${view}`)}
            </p>
            <div className={GUIDED_START_LAYOUT.picker}>
              <label className="sr-only" htmlFor={pickerId}>
                {t("picker.label")}
              </label>
              <RelationshipParticipantPicker
                bookId={bookId}
                describedBy={descriptionId}
                excludedIds={[]}
                id={pickerId}
                invalid={false}
                onBlur={() => undefined}
                onChange={(participant) => onChoose(participant.id)}
                placeholder={t("guided.start.placeholder")}
                ref={pickerRef}
                value={null}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function GuidedStartLoading() {
  const t = useTranslations("common");

  return (
    <div className={GUIDED_START_LAYOUT.container}>
      <section aria-busy="true" className={GUIDED_START_LAYOUT.frame}>
        <div className={GUIDED_START_LAYOUT.body}>
          <Skeleton className={cn(GUIDED_START_LAYOUT.illustration, "aspect-4/3 rounded-2xl")} />
          <div className={GUIDED_START_LAYOUT.text}>
            <Skeleton className="mx-auto h-8 w-56 max-w-full @2xl/guided-start:mx-0" />
            <Skeleton className="mx-auto mt-3 h-4 w-full max-w-sm @2xl/guided-start:mx-0" />
            <Skeleton className={cn(GUIDED_START_LAYOUT.picker, "h-11 sm:h-10")} />
          </div>
        </div>
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      </section>
    </div>
  );
}
