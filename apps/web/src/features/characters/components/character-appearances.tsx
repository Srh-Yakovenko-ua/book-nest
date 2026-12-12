"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { appearanceListWindow } from "../model/character-appearances";
import { explicitImportance } from "../model/character-options";
import { CharacterBookCover } from "./character-book-cover";
import { CharacterRailCard } from "./character-rail-card";

export type AppearanceListState = {
  mobileOpen: boolean;
};

type CharacterAppearanceRowProps = {
  appearance: BookCharacterView;
  isActive: boolean;
  onSelect: (bookId: string) => void;
};

type CharacterAppearancesPanelProps = CharacterAppearancesProps & {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
};

type CharacterAppearancesProps = {
  activeBookId: Nullable<string>;
  appearances: BookCharacterView[];
  listState: AppearanceListState;
  onListStateChange: (next: AppearanceListState) => void;
  onOpenAll: () => void;
  onOpenBook: (bookId: string) => void;
};

export function CharacterAppearanceRow({
  appearance,
  isActive,
  onSelect,
}: CharacterAppearanceRowProps) {
  const t = useTranslations("characters.page");
  const tImportance = useTranslations("characters.importance");
  const importance = explicitImportance(appearance.importance);
  const { book } = appearance;

  return (
    <li
      className={cn(
        "flex items-stretch gap-1 rounded-lg border transition-colors",
        isActive
          ? "border-accent-border bg-secondary/60"
          : "border-border hover:border-accent-border",
      )}
    >
      <TooltipHint label={book.title}>
        <button
          aria-current={isActive ? "true" : undefined}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          data-appearance-row={appearance.bookId}
          onClick={() => {
            if (!isActive) onSelect(appearance.bookId);
          }}
          type="button"
        >
          <CharacterBookCover className="w-10" cover={book.cover} seed={book.id} />

          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="line-clamp-2 text-sm font-medium break-words text-foreground">
              {book.title}
            </span>
            {book.series === null ? null : (
              <span className="truncate text-xs text-muted-foreground">
                {book.series.partNumber === null
                  ? book.series.name
                  : t("seriesPart", { name: book.series.name, part: book.series.partNumber })}
              </span>
            )}
            {importance === null && !appearance.isPovCharacter && !isActive ? null : (
              <span className="flex flex-wrap items-center gap-1.5">
                {importance === null ? null : (
                  <Badge variant="secondary">{tImportance(importance)}</Badge>
                )}
                {appearance.isPovCharacter ? <Badge variant="info">{t("pov")}</Badge> : null}
                {isActive ? (
                  <span className="text-xs font-medium text-brand">{t("currentBook")}</span>
                ) : null}
              </span>
            )}
          </span>
        </button>
      </TooltipHint>

      <TooltipHint label={t("openBook", { title: book.title })}>
        <Link
          aria-label={t("openBook", { title: book.title })}
          className="grid w-10 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          href={`/books/${book.id}`}
        >
          <UiIcon name="external" size={16} />
        </Link>
      </TooltipHint>
    </li>
  );
}

export function CharacterAppearancesMobile(props: CharacterAppearancesProps) {
  const t = useTranslations("characters.page");
  const { appearances, listState, onListStateChange } = props;
  const [onlyAppearance, ...otherAppearances] = appearances;

  if (onlyAppearance === undefined) return null;

  if (otherAppearances.length === 0) {
    return (
      <ul>
        <CharacterAppearanceRow
          appearance={onlyAppearance}
          isActive={onlyAppearance.bookId === props.activeBookId}
          onSelect={props.onOpenBook}
        />
      </ul>
    );
  }

  return (
    <Collapsible
      className="rounded-xl border border-border bg-card text-card-foreground shadow-detail-block"
      onOpenChange={(mobileOpen) => onListStateChange({ ...listState, mobileOpen })}
      open={listState.mobileOpen}
    >
      <h2>
        <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="font-heading text-base font-semibold text-ink">
              {t("appearancesSection")}
            </span>
            <span className="text-sm text-muted-foreground">
              {t("appearancesCount", { count: appearances.length })}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          />
        </CollapsibleTrigger>
      </h2>
      <CollapsibleContent className="px-4 pb-4">
        <AppearanceList {...props} />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function CharacterAppearancesPanel({
  fallbackFocusRef,
  ...props
}: CharacterAppearancesPanelProps) {
  const t = useTranslations("characters.page");
  const cardRef = useRefocusWhenRemoved<HTMLDivElement>(() =>
    fallbackFocusRef.current?.focus({ preventScroll: true }),
  );

  if (props.appearances.length === 0) return null;

  return (
    <CharacterRailCard
      meta={t("appearancesCount", { count: props.appearances.length })}
      ref={cardRef}
      title={t("appearancesSection")}
    >
      <AppearanceList {...props} />
    </CharacterRailCard>
  );
}

function AppearanceList({
  activeBookId,
  appearances,
  onOpenAll,
  onOpenBook,
}: CharacterAppearancesProps) {
  const t = useTranslations("characters.page");
  const { hasMore, pinned, rows } = appearanceListWindow({ activeBookId, appearances });

  return (
    <div className="flex flex-col gap-3">
      {pinned === null ? null : (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("pinnedContext")}
          </span>
          <ul>
            <CharacterAppearanceRow appearance={pinned} isActive onSelect={onOpenBook} />
          </ul>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {rows.map((appearance) => (
          <CharacterAppearanceRow
            appearance={appearance}
            isActive={appearance.bookId === activeBookId}
            key={appearance.bookId}
            onSelect={onOpenBook}
          />
        ))}
      </ul>
      {hasMore ? (
        <Button className="self-start" onClick={onOpenAll} size="sm" variant="ghost">
          {t("showAllAppearances", { count: appearances.length })}
        </Button>
      ) : null}
    </div>
  );
}
