"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import { appearanceListWindow } from "../model/character-appearances";
import { explicitImportance } from "../model/character-options";
import { useCharacterBookSeriesLabel } from "../model/use-character-book-series-label";
import { CharacterBookCover } from "./character-book-cover";
import { CharacterRailCard } from "./character-rail-card";

const PANEL_TITLE_KEY = {
  "book-navigation": "hub.books.navigation.title",
  default: "appearancesSection",
} as const satisfies Record<AppearanceNavigationVariant, string>;

export type AppearanceListState = {
  mobileOpen: boolean;
};

type AppearanceBadgesProps = {
  appearance: BookCharacterView;
  isActive: boolean;
};

type AppearanceListProps = CharacterAppearancesProps & {
  variant: AppearanceNavigationVariant;
};

type AppearanceNavigationVariant = "book-navigation" | "default";

type AppearanceRowProps = {
  appearance: BookCharacterView;
  onSelect: (bookId: string) => void;
};

type AppearanceRowSummaryProps = {
  appearance: BookCharacterView;
  children?: ReactNode;
};

type CharacterAppearanceRowProps = AppearanceRowProps &
  ({ isActive: boolean; variant?: AppearanceNavigationVariant } | { variant: "books-list" });

type CharacterAppearancesPanelProps = CharacterAppearancesProps & {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  variant?: AppearanceNavigationVariant;
};

type CharacterAppearancesProps = {
  activeBookId: Nullable<string>;
  appearances: BookCharacterView[];
  listState: AppearanceListState;
  onListStateChange: (next: AppearanceListState) => void;
  onOpenAll: () => void;
  onOpenBook: (bookId: string) => void;
};

export function CharacterAppearanceRow(props: CharacterAppearanceRowProps) {
  switch (props.variant) {
    case "book-navigation":
      return (
        <BookNavigationAppearanceRow
          appearance={props.appearance}
          isActive={props.isActive}
          onSelect={props.onSelect}
        />
      );
    case "books-list":
      return <BooksListAppearanceRow appearance={props.appearance} onSelect={props.onSelect} />;
    case "default":
    case undefined:
      return (
        <DefaultAppearanceRow
          appearance={props.appearance}
          isActive={props.isActive}
          onSelect={props.onSelect}
        />
      );
    default:
      return assertNever(props);
  }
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
            <span className="font-sans text-base font-semibold text-ink">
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
        <AppearanceList {...props} variant="default" />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function CharacterAppearancesPanel({
  fallbackFocusRef,
  variant = "default",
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
      title={t(PANEL_TITLE_KEY[variant])}
    >
      <AppearanceList {...props} variant={variant} />
    </CharacterRailCard>
  );
}

function AppearanceBadges({ appearance, isActive }: AppearanceBadgesProps) {
  const t = useTranslations("characters.page");
  const tImportance = useTranslations("characters.importance");
  const importance = explicitImportance(appearance.importance);

  if (importance === null && !appearance.isPovCharacter && !isActive) return null;

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {importance === null ? null : <Badge variant="secondary">{tImportance(importance)}</Badge>}
      {appearance.isPovCharacter ? <Badge variant="info">{t("pov")}</Badge> : null}
      {isActive ? <CurrentBookMark /> : null}
    </span>
  );
}

function AppearanceList({
  activeBookId,
  appearances,
  onOpenAll,
  onOpenBook,
  variant,
}: AppearanceListProps) {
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
            <CharacterAppearanceRow
              appearance={pinned}
              isActive
              onSelect={onOpenBook}
              variant={variant}
            />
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
            variant={variant}
          />
        ))}
      </ul>
      {hasMore ? (
        <AppearanceListMore count={appearances.length} onOpenAll={onOpenAll} variant={variant} />
      ) : null}
    </div>
  );
}

function AppearanceListMore({
  count,
  onOpenAll,
  variant,
}: {
  count: number;
  onOpenAll: () => void;
  variant: AppearanceNavigationVariant;
}) {
  const t = useTranslations("characters.page");

  if (variant === "book-navigation") {
    return (
      <Button className="w-full justify-between" onClick={onOpenAll} size="card" variant="link">
        {t("hub.books.navigation.all", { count })}
        <UiIcon name="chevron-right" size={16} />
      </Button>
    );
  }

  return (
    <Button className="self-start" onClick={onOpenAll} size="sm" variant="ghost">
      {t("showAllAppearances", { count })}
    </Button>
  );
}

function AppearanceRowSummary({ appearance, children }: AppearanceRowSummaryProps) {
  const seriesLabelOf = useCharacterBookSeriesLabel();
  const { book } = appearance;
  const seriesLabel = seriesLabelOf(book.series);

  return (
    <>
      <CharacterBookCover className="w-10" cover={book.cover} seed={book.id} />

      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm font-medium break-words text-foreground">
          {book.title}
        </span>
        {seriesLabel === null ? null : (
          <span className="truncate text-xs text-muted-foreground">{seriesLabel}</span>
        )}
        {children}
      </span>
    </>
  );
}

function BookNavigationAppearanceRow({
  appearance,
  isActive,
  onSelect,
}: AppearanceRowProps & { isActive: boolean }) {
  const { book } = appearance;

  return (
    <li>
      <TooltipHint label={book.title}>
        <button
          aria-current={isActive ? "true" : undefined}
          className={cn(
            "flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            isActive
              ? "border-accent-border bg-secondary/60"
              : "cursor-pointer border-border hover:border-accent-border hover:bg-secondary/40 active:bg-secondary/70",
          )}
          data-appearance-row={appearance.bookId}
          onClick={() => {
            if (!isActive) onSelect(appearance.bookId);
          }}
          type="button"
        >
          <AppearanceRowSummary appearance={appearance} />
          <UiIcon
            className={isActive ? "text-brand" : "text-muted-foreground"}
            name={isActive ? "check" : "chevron-right"}
            size={16}
          />
        </button>
      </TooltipHint>
    </li>
  );
}

function BooksListAppearanceRow({ appearance, onSelect }: AppearanceRowProps) {
  return (
    <li data-appearance-id={appearance.bookId}>
      <TooltipHint label={appearance.book.title}>
        <button
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-border p-2.5 text-left transition-colors outline-none hover:border-accent-border hover:bg-secondary/40 focus-visible:border-accent-border focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-secondary/70"
          data-appearance-row={appearance.bookId}
          onClick={() => onSelect(appearance.bookId)}
          type="button"
        >
          <AppearanceRowSummary appearance={appearance}>
            <AppearanceBadges appearance={appearance} isActive={false} />
          </AppearanceRowSummary>
          <UiIcon className="text-muted-foreground" name="chevron-right" size={16} />
        </button>
      </TooltipHint>
    </li>
  );
}

function CurrentBookMark() {
  const t = useTranslations("characters.page");

  return <span className="text-xs font-medium text-brand">{t("currentBook")}</span>;
}

function DefaultAppearanceRow({
  appearance,
  isActive,
  onSelect,
}: AppearanceRowProps & { isActive: boolean }) {
  const t = useTranslations("characters.page");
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
          <AppearanceRowSummary appearance={appearance}>
            <AppearanceBadges appearance={appearance} isActive={isActive} />
          </AppearanceRowSummary>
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
