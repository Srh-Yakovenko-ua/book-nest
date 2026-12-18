import type {
  BookFormat,
  OwnershipStatus,
  ReadingStatus,
  SeriesBookView,
  SeriesDetailsView,
} from "@app/shared";

import type { UiIconName } from "@/components/icons";
import type { LibraryBook, ReadingFormIntent } from "@/features/books";

import {
  canStartFromQueue,
  primaryReadingIntent,
} from "@/features/books/model/book-reading-action";
import {
  bookFormats,
  findStatusDefinition,
  ownershipStatuses,
  readingStatuses,
} from "@/lib/book-status";

import { authorsDifferFromSeries, publisherDiffersFromSeries } from "./series-details-derive";

const PERCENT_MAX = 100;

const READING_NOW_STATUSES: ReadonlySet<ReadingStatus> = new Set<ReadingStatus>([
  "reading",
  "rereading",
]);

export type SeriesBookPrimaryAction =
  | { intent: ReadingFormIntent; kind: "reading" }
  | { kind: "history" }
  | { kind: "progress" }
  | { kind: "queueStart" };

export type SeriesBookRouteState = "next" | "read" | "unread";

export type SeriesDeliveryContext = {
  expectedDeliveryDate: null | string;
  service: null | string;
  trackingUrl: null | string;
};

export type SeriesEditionLine = {
  icon: UiIconName;
  label: string;
};

export type SeriesLibraryBookLabels = {
  ageBadge18Plus: string;
  authorsUnknown: string;
  formatLabel: (value: BookFormat) => string;
  ownershipLabel: (value: OwnershipStatus) => string;
  pagesText: (value: number) => string;
  ratingLabel: (value: number) => string;
  statusLabel: (value: ReadingStatus) => string;
};

export type SeriesLoanContext =
  | { expectedReturn: null | string; kind: "lent"; personName: string }
  | { kind: "borrowed"; personName: string };

export type SeriesPersonalState =
  | { finishedAt: string; kind: "finished" }
  | { kind: "dnf" }
  | { kind: "paused"; pages: null | SeriesProgressPages }
  | {
      kind: "progress";
      pages: SeriesProgressPages;
      percent: number;
      rereading: boolean;
      startedAt: null | string;
    };

export type SeriesReadingTarget = {
  id: string;
  intent: ReadingFormIntent;
  title: string;
};

export type SeriesStartTarget = {
  id: string;
  title: string;
};

type SeriesProgressPages = {
  current: number;
  total: number;
};

export function isReadingNow(status: ReadingStatus): boolean {
  return READING_NOW_STATUSES.has(status);
}

export function seriesBookDeliveryContext(book: SeriesBookView): SeriesDeliveryContext | undefined {
  if (book.ownershipStatus !== "in_transit" || book.activeDelivery === null) return undefined;
  return {
    expectedDeliveryDate: book.activeDelivery.expectedDeliveryDate,
    service: book.activeDelivery.deliveryService,
    trackingUrl: book.activeDelivery.trackingUrl,
  };
}

export function seriesBookEdition({
  book,
  labels,
  seriesPublishers,
}: {
  book: SeriesBookView;
  labels: SeriesLibraryBookLabels;
  seriesPublishers: SeriesDetailsView["publishers"];
}): SeriesEditionLine[] {
  const formatLines = book.formats.flatMap((value) => {
    const base = bookFormats.find((entry) => entry.value === value);
    if (base === undefined) return [];
    return [{ icon: base.icon, label: labels.formatLabel(value) }];
  });

  const pagesLines =
    book.pagesCount === null
      ? []
      : [{ icon: "pages" as const, label: labels.pagesText(book.pagesCount) }];

  const yearLines =
    book.publicationYear === null
      ? []
      : [{ icon: "calendar" as const, label: String(book.publicationYear) }];

  const publisherLines =
    book.publisher !== null &&
    publisherDiffersFromSeries({ bookPublisher: book.publisher, seriesPublishers })
      ? [{ icon: "building" as const, label: book.publisher.name }]
      : [];

  return [...formatLines, ...pagesLines, ...yearLines, ...publisherLines];
}

export function seriesBookLoanContext(book: SeriesBookView): SeriesLoanContext | undefined {
  if (book.loanInfo === null) return undefined;
  if (book.ownershipStatus === "lent_to_someone") {
    return {
      expectedReturn: book.loanInfo.expectedReturnDate,
      kind: "lent",
      personName: book.loanInfo.personName,
    };
  }
  if (book.ownershipStatus === "borrowed_from_someone") {
    return { kind: "borrowed", personName: book.loanInfo.personName };
  }
  return undefined;
}

export function seriesBookPersonalState(book: SeriesBookView): SeriesPersonalState | undefined {
  const pages = seriesProgressPages(book);

  if (isReadingNow(book.readingStatus)) {
    if (pages === null) return undefined;
    return {
      kind: "progress",
      pages,
      percent: Math.round((pages.current / pages.total) * PERCENT_MAX),
      rereading: book.readingStatus === "rereading",
      startedAt: book.startedAt,
    };
  }

  if (book.readingStatus === "paused") return { kind: "paused", pages };
  if (book.readingStatus === "dnf") return { kind: "dnf" };
  if (book.readingStatus === "finished" && book.finishedAt !== null) {
    return { finishedAt: book.finishedAt, kind: "finished" };
  }
  return undefined;
}

export function seriesBookPrimaryAction({
  isInReadingQueue,
  isNextInOrder,
  readingStatus,
}: {
  isInReadingQueue: boolean;
  isNextInOrder: boolean;
  readingStatus: ReadingStatus;
}): SeriesBookPrimaryAction | undefined {
  const intent = primaryReadingIntent(readingStatus);
  switch (intent) {
    case "editStatus":
    case "finish":
    case "pause":
      return undefined;
    case "progress":
      return { kind: "progress" };
    case "reread":
      return { kind: "history" };
    case "resume":
      return { intent, kind: "reading" };
    case "return":
    case "start":
      if (!isNextInOrder) return undefined;
      if (canStartFromQueue({ queued: isInReadingQueue, status: readingStatus })) {
        return { kind: "queueStart" };
      }
      return { intent, kind: "reading" };
  }
}

export function seriesBookRouteState({
  isNextInOrder,
  readingStatus,
}: {
  isNextInOrder: boolean;
  readingStatus: ReadingStatus;
}): SeriesBookRouteState {
  if (isNextInOrder) return "next";
  if (readingStatus === "finished") return "read";
  return "unread";
}

export function toSeriesLibraryBook({
  book,
  labels,
  seriesAuthors,
}: {
  book: SeriesBookView;
  labels: SeriesLibraryBookLabels;
  seriesAuthors: SeriesDetailsView["authors"];
}): LibraryBook {
  const baseStatus = findStatusDefinition({ entries: readingStatuses, value: book.readingStatus });
  const ownershipBase = ownershipStatuses.find((entry) => entry.value === book.ownershipStatus);
  const rating = book.rating === null || book.rating === 0 ? undefined : book.rating;

  return {
    ageBadge: book.ageCategory === "18_plus" ? labels.ageBadge18Plus : undefined,
    authors: contextAuthors({ book, labels, seriesAuthors }),
    cover: book.cover ? { alt: book.title, src: book.cover.urls.card } : undefined,
    href: `/books/${book.id}`,
    id: book.id,
    isFavorite: book.isFavorite,
    originalTitle: book.originalTitle ?? undefined,
    ownership:
      book.ownershipStatus === "none" || ownershipBase === undefined
        ? undefined
        : { ...ownershipBase, label: labels.ownershipLabel(book.ownershipStatus) },
    ownershipStatus: book.ownershipStatus,
    rating,
    ratingLabel: rating === undefined ? undefined : labels.ratingLabel(rating),
    readingStatus: book.readingStatus,
    status: { ...baseStatus, label: labels.statusLabel(book.readingStatus) },
    title: book.title,
  };
}

function contextAuthors({
  book,
  labels,
  seriesAuthors,
}: {
  book: SeriesBookView;
  labels: SeriesLibraryBookLabels;
  seriesAuthors: SeriesDetailsView["authors"];
}): string[] {
  if (!authorsDifferFromSeries({ bookAuthors: book.authors, seriesAuthors })) return [];
  if (book.authors.length === 0) return [labels.authorsUnknown];
  return book.authors.map((author) => author.name);
}

function seriesProgressPages(book: SeriesBookView): null | SeriesProgressPages {
  if (book.currentPage === null || book.pagesCount === null || book.pagesCount <= 0) {
    return null;
  }
  return { current: book.currentPage, total: book.pagesCount };
}
