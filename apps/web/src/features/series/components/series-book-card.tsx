"use client";

import type { SeriesBookView, SeriesDetailsView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ReadingFormIntent } from "@/features/books";
import type { LibraryBook } from "@/features/books/model/library-book";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToggleFavorite } from "@/features/books/api/use-book-actions";
import { useFreshBookEdit } from "@/features/books/api/use-update-book";
import { BookRow } from "@/features/books/components/book-row";
import { isBookEditConflict } from "@/features/books/model/book-edit-conflict";
import { READING_INTENT_PRESENTATION } from "@/features/books/model/book-reading-action";
import { useWriteFailureToast } from "@/hooks/use-write-failure-toast";
import { Link } from "@/i18n/navigation";
import { formatDate, formatDateLong } from "@/lib/format";
import { linkSavedToast } from "@/lib/recovery-feedback";
import { cn } from "@/lib/utils";

import type {
  SeriesBookPrimaryAction,
  SeriesDeliveryContext,
  SeriesEditionLine,
  SeriesLibraryBookLabels,
  SeriesLoanContext,
  SeriesPersonalState,
  SeriesReadingTarget,
  SeriesStartTarget,
} from "../model/series-library-book";

import {
  isReadingNow,
  seriesBookDeliveryContext,
  seriesBookEdition,
  seriesBookLoanContext,
  seriesBookPersonalState,
  seriesBookPrimaryAction,
  seriesBookRouteState,
  toSeriesLibraryBook,
} from "../model/series-library-book";
import { RemoveBookFromSeriesDialog } from "./remove-book-from-series-dialog";

type SeriesBookCardProps = {
  activeProgressBookId: null | string;
  book: SeriesBookView;
  isNextInOrder: boolean;
  onChangeReading: (target: SeriesReadingTarget) => void;
  onStartReading: (target: SeriesStartTarget) => void;
  onUpdateProgress: (bookId: string) => void;
  seriesAuthors: SeriesDetailsView["authors"];
  seriesId: string;
  seriesName: string;
  seriesPublishers: SeriesDetailsView["publishers"];
};

export function SeriesBookCard({
  activeProgressBookId,
  book,
  isNextInOrder,
  onChangeReading,
  onStartReading,
  onUpdateProgress,
  seriesAuthors,
  seriesId,
  seriesName,
  seriesPublishers,
}: SeriesBookCardProps) {
  const t = useTranslations("series.details.row");
  const tLibrary = useTranslations("books.library");
  const tOwnership = useTranslations("books.ownershipStatus.options");
  const tReading = useTranslations("books.readingStatus.options");
  const tFormat = useTranslations("books.format.options");
  const tAge = useTranslations("books.classification.ageCategoryLabels");
  const tToast = useTranslations("series.toast");
  const tEditConflict = useTranslations("books.editConflict");

  const [removeOpen, setRemoveOpen] = useState(false);
  const removeFromSeries = useFreshBookEdit({
    id: book.id,
    isAsShown: (fresh) => fresh.series?.id === seriesId,
  });
  const toggleFavorite = useToggleFavorite();
  const showWriteFailure = useWriteFailureToast();

  const labels: SeriesLibraryBookLabels = {
    ageBadge18Plus: tAge("18_plus"),
    authorsUnknown: t("authorsUnknown"),
    formatLabel: (value) => tFormat(value),
    ownershipLabel: (value) => tOwnership(value),
    pagesText: (value) => tLibrary("meta.pages", { value }),
    ratingLabel: (value) => tLibrary("rating.ariaLabel", { value }),
    statusLabel: (value) => tReading(value),
  };

  const libraryBook = toSeriesLibraryBook({ book, labels, seriesAuthors });
  const edition = seriesBookEdition({ book, labels, seriesPublishers });
  const personalState = seriesBookPersonalState(book);
  const loanContext = seriesBookLoanContext(book);
  const deliveryContext = seriesBookDeliveryContext(book);
  const routeState = seriesBookRouteState({ isNextInOrder, readingStatus: book.readingStatus });
  const primaryAction = seriesBookPrimaryAction({
    isInReadingQueue: book.isInReadingQueue,
    isNextInOrder,
    readingStatus: book.readingStatus,
  });
  const favoriteLabel = book.isFavorite
    ? tLibrary("actions.unfavorite")
    : tLibrary("actions.favorite");

  function onConfirmRemove() {
    removeFromSeries.mutate(
      { bookType: "solo" },
      {
        onError: (error) =>
          showWriteFailure({
            error,
            rejected: isBookEditConflict(error) ? tEditConflict("title") : tToast("error"),
          }),
        onSuccess: (updated) => {
          linkSavedToast({ toastId: toast.success(tToast("bookRemoved")), write: updated });
          setRemoveOpen(false);
        },
      },
    );
  }

  return (
    <>
      <BookRow
        accent={routeState === "unread" && isReadingNow(book.readingStatus)}
        actionsSlot={
          <div className="relative z-10">
            {primaryAction === undefined ? null : (
              <SeriesBookPrimaryActionButton
                action={primaryAction}
                historyHref={`/books/${book.id}?tab=history`}
                isProgressPending={activeProgressBookId === book.id}
                onChangeReading={(intent) =>
                  onChangeReading({ id: book.id, intent, title: book.title })
                }
                onStartReading={() => onStartReading({ id: book.id, title: book.title })}
                onUpdateProgress={() => onUpdateProgress(book.id)}
              />
            )}
          </div>
        }
        book={libraryBook}
        coverAspect="portrait"
        kebab={
          <div className="flex items-center gap-0.5 touch-group-0.25">
            <TooltipHint label={favoriteLabel}>
              <Button
                aria-label={favoriteLabel}
                aria-pressed={book.isFavorite}
                className={cn(
                  "max-sm:touch-target",
                  "size-8 rounded-lg border transition-all duration-[180ms] ease-out",
                  book.isFavorite
                    ? "border-brand bg-brand text-white shadow-btn hover:border-primary-hover hover:bg-primary-hover hover:text-white dark:hover:bg-primary-hover"
                    : "border-border bg-card text-muted-foreground hover:border-brand hover:text-brand",
                )}
                disabled={toggleFavorite.isPending}
                onClick={() =>
                  toggleFavorite.mutate(
                    { id: book.id, isFavorite: !book.isFavorite },
                    { onError: (error) => showWriteFailure({ error, rejected: tToast("error") }) },
                  )
                }
                size="icon-sm"
                variant="ghost"
              >
                <UiIcon name={book.isFavorite ? "heart-fill" : "heart"} size={18} />
              </Button>
            </TooltipHint>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  aria-label={t("menu")}
                  className="size-8 rounded-lg border border-border bg-card text-muted-foreground transition-all duration-[180ms] ease-out hover:border-brand hover:text-brand max-sm:touch-target"
                  size="icon-sm"
                  variant="ghost"
                >
                  <UiIcon name="more" size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => setRemoveOpen(true)} variant="destructive">
                  <UiIcon name="x-circle" size={16} />
                  {t("remove")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
        linkComponent={Link}
        note={edition.length === 0 ? undefined : <SeriesBookEdition lines={edition} />}
        statusPlacement="column"
        statusSlot={
          <SeriesStatusZone
            deliveryContext={deliveryContext}
            isInReadingQueue={book.isInReadingQueue}
            loanContext={loanContext}
            ownership={libraryBook.ownership}
            personalState={personalState}
            status={libraryBook.status}
          />
        }
        tone={routeState === "unread" ? undefined : routeState}
      />

      <RemoveBookFromSeriesDialog
        bookTitle={book.title}
        isRemoving={removeFromSeries.isPending}
        onConfirm={onConfirmRemove}
        onOpenChange={(open) => {
          if (!open && !removeFromSeries.isPending) setRemoveOpen(false);
        }}
        open={removeOpen}
        partNumber={book.partNumber}
        seriesName={seriesName}
      />
    </>
  );
}

function assertNever(value: never): never {
  throw new Error(`Unexpected series personal state: ${JSON.stringify(value)}`);
}

function SeriesBookEdition({ lines }: { lines: SeriesEditionLine[] }) {
  return (
    <div className="flex flex-col gap-1">
      {lines.map((line) => (
        <span
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
          key={`${line.icon}-${line.label}`}
        >
          <UiIcon className="shrink-0 text-icon" name={line.icon} size={15} />
          {line.label}
        </span>
      ))}
    </div>
  );
}

function SeriesBookPrimaryActionButton({
  action,
  historyHref,
  isProgressPending,
  onChangeReading,
  onStartReading,
  onUpdateProgress,
}: {
  action: SeriesBookPrimaryAction;
  historyHref: string;
  isProgressPending: boolean;
  onChangeReading: (intent: ReadingFormIntent) => void;
  onStartReading: () => void;
  onUpdateProgress: () => void;
}) {
  const t = useTranslations("series.details.row");
  const tReading = useTranslations("books.details.reading");
  const tIntents = useTranslations("books.details.reading.intents");

  if (action.kind === "history") {
    return (
      <Button asChild size="sm" variant="outline">
        <Link href={historyHref}>
          <UiIcon name="clock" size={14} />
          {t("history")}
        </Link>
      </Button>
    );
  }

  if (action.kind === "queueStart") {
    return (
      <Button onClick={onStartReading} size="sm">
        <UiIcon name={READING_INTENT_PRESENTATION.start.icon} size={14} />
        {tIntents("start")}
      </Button>
    );
  }

  if (action.kind === "reading") {
    const { intent } = action;
    return (
      <Button onClick={() => onChangeReading(intent)} size="sm">
        <UiIcon name={READING_INTENT_PRESENTATION[intent].icon} size={14} />
        {tIntents(intent)}
      </Button>
    );
  }

  return (
    <Button loading={isProgressPending} onClick={onUpdateProgress} size="sm">
      <UiIcon name="edit" size={14} />
      {tReading("updateCta")}
    </Button>
  );
}

function SeriesDeliveryContextLines({ context }: { context: SeriesDeliveryContext }) {
  const t = useTranslations("series.details.row");
  const locale = useLocale();

  return (
    <>
      {context.expectedDeliveryDate === null ? null : (
        <span className="text-xs text-muted-foreground">
          {t("inTransit", { date: formatDate(context.expectedDeliveryDate, locale) })}
        </span>
      )}

      {context.service === null ? null : context.trackingUrl === null ? (
        <span className="text-xs text-muted-foreground">{context.service}</span>
      ) : (
        <a
          className="relative z-10 inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
          href={context.trackingUrl}
          rel="noreferrer"
          target="_blank"
        >
          <UiIcon className="shrink-0 text-icon" name="external" size={14} />
          {context.service}
        </a>
      )}
    </>
  );
}

function SeriesLoanContextLines({ context }: { context: SeriesLoanContext }) {
  const t = useTranslations("series.details.row");
  const locale = useLocale();

  if (context.kind === "borrowed") {
    return (
      <span className="text-xs text-muted-foreground">
        {t("borrowedFrom", { name: context.personName })}
      </span>
    );
  }

  return (
    <>
      <span className="text-xs text-muted-foreground">
        {t("lentTo", { name: context.personName })}
      </span>

      {context.expectedReturn === null ? null : (
        <span className="text-xs text-muted-foreground">
          {t("expectedReturn", { date: formatDate(context.expectedReturn, locale) })}
        </span>
      )}
    </>
  );
}

function SeriesPersonalStateRow({ state }: { state: SeriesPersonalState }) {
  const t = useTranslations("series.details.row");
  const locale = useLocale();

  switch (state.kind) {
    case "dnf":
      return <span className="text-xs text-muted-foreground">{t("dnf")}</span>;
    case "finished":
      return (
        <span className="text-xs text-muted-foreground">
          {t("finishedOn", { date: formatDateLong(state.finishedAt, locale) })}
        </span>
      );
    case "paused":
      return (
        <span className="text-xs text-muted-foreground tabular-nums">
          {state.pages === null
            ? t("pausedShort")
            : t("paused", { current: state.pages.current, total: state.pages.total })}
        </span>
      );
    case "progress":
      return (
        <div className="flex flex-col gap-1">
          {state.startedAt === null ? null : (
            <span className="text-xs text-muted-foreground">
              {t(state.rereading ? "rereadingSince" : "readingSince", {
                date: formatDateLong(state.startedAt, locale),
              })}
            </span>
          )}
          <Progress
            aria-label={t("progress", { current: state.pages.current, total: state.pages.total })}
            aria-valuenow={state.percent}
            className="h-1 w-full max-w-28"
            value={state.percent}
          />
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("progressLine", {
              current: state.pages.current,
              percent: state.percent,
              total: state.pages.total,
            })}
          </span>
        </div>
      );
    default:
      return assertNever(state);
  }
}

function SeriesStatusZone({
  deliveryContext,
  isInReadingQueue,
  loanContext,
  ownership,
  personalState,
  status,
}: {
  deliveryContext?: SeriesDeliveryContext;
  isInReadingQueue: boolean;
  loanContext?: SeriesLoanContext;
  ownership?: LibraryBook["ownership"];
  personalState?: SeriesPersonalState;
  status: LibraryBook["status"];
}) {
  const tQueue = useTranslations("books.details.queue");

  return (
    <div className="flex shrink-0 flex-col gap-2 @xl/book-row:w-40">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge entry={status} />

        {ownership === undefined ? null : <StatusBadge entry={ownership} />}

        {isInReadingQueue ? (
          <StatusBadge
            entry={{ icon: "list", label: tQueue("inQueue"), tone: "info", value: "in_queue" }}
          />
        ) : null}
      </div>

      {personalState === undefined ? null : <SeriesPersonalStateRow state={personalState} />}

      {loanContext === undefined ? null : <SeriesLoanContextLines context={loanContext} />}

      {deliveryContext === undefined ? null : (
        <SeriesDeliveryContextLines context={deliveryContext} />
      )}
    </div>
  );
}
