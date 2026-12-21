import type { QueryKeyMatcher } from "@/lib/query-keys";

import { wishlistKeys } from "@/features/books-to-buy/api/wishlist-keys";
import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { characterKeys, matchesTitledCharacterKey } from "@/features/characters/api/character-keys";
import { matchesDeliveryKey } from "@/features/delivery/api/delivery-keys";
import { genresKeys, matchesGenreDerivedKey } from "@/features/genres/api/genres-keys";
import { listKeys } from "@/features/lists/api/list-keys";
import { matchesLoans } from "@/features/loans/api/loan-keys";
import {
  matchesNotesKey,
  matchesNotesReaderContextKey,
  matchesSeriesNotesKey,
  notesKeys,
} from "@/features/notes/api/notes-keys";
import {
  matchesPublisherCatalogKey,
  publisherKeys,
} from "@/features/publishers/api/publisher-keys";
import { quoteKeys } from "@/features/quotes/api/quote-keys";
import { goalKeys } from "@/features/reading-goals/api/goal-keys";
import { matchesSeriesKey, seriesKeys } from "@/features/series/api/series-keys";
import { matchesStatisticsKey } from "@/features/statistics/api/statistics-keys";
import { matchesTagAggregateKey, matchesTagPickerKey } from "@/features/tags/api/tags-keys";
import { timelineKeys } from "@/features/timeline/api/timeline-keys";
import { matchesAnyKeyPrefix, matchesApiRoot } from "@/lib/query-keys";

import { matchesBookKey, matchesTitledBookKey } from "./book-keys";
import { matchesReadingQueueKey, matchesTitledReadingQueueKey } from "./reading-queue-keys";

export const BOOK_KEY_FAMILIES = {
  authorPickers: matchesApiRoot("/api/authors"),
  books: matchesBookKey,
  characters: matchesAnyKeyPrefix(characterKeys.all, characterKeys.groupOptionsScope()),
  delivery: matchesDeliveryKey,
  genreDerived: matchesGenreDerivedKey,
  goals: matchesAnyKeyPrefix(goalKeys.root),
  home: matchesApiRoot("/api/home"),
  lists: matchesAnyKeyPrefix(listKeys.root),
  loans: matchesLoans,
  notes: matchesNotesKey,
  publisherCatalog: matchesPublisherCatalogKey,
  publisherPicker: matchesAnyKeyPrefix(publisherKeys.picker.all),
  quotes: matchesAnyKeyPrefix(quoteKeys.root),
  readingQueue: matchesReadingQueueKey,
  recentGenres: matchesAnyKeyPrefix(genresKeys.recent),
  series: matchesSeriesKey,
  seriesNotes: matchesSeriesNotesKey,
  statistics: matchesStatisticsKey,
  tagAggregates: matchesTagAggregateKey,
  tagPickers: matchesTagPickerKey,
  titledBooks: matchesTitledBookKey,
  titledCharacters: matchesTitledCharacterKey,
  titledGoals: matchesAnyKeyPrefix(goalKeys.goals),
  titledLists: matchesAnyKeyPrefix(listKeys.details, listKeys.overviews),
  titledPublishers: matchesAnyKeyPrefix(publisherKeys.overviews),
  titledQueue: matchesTitledReadingQueueKey,
  trash: matchesApiRoot("/api/trash"),
  wishlist: matchesAnyKeyPrefix(wishlistKeys.root),
} as const satisfies Record<string, QueryKeyMatcher>;

type BookKeyFamily = keyof typeof BOOK_KEY_FAMILIES;

const LIST_LIFECYCLE_FAMILIES = [
  "books",
  "lists",
  "statistics",
  "goals",
  "home",
  "trash",
] as const satisfies readonly BookKeyFamily[];

const READING_STATE_FAMILIES = [
  "books",
  "readingQueue",
  "lists",
  "series",
  "statistics",
  "goals",
  "publisherCatalog",
  "genreDerived",
  "delivery",
  "home",
] as const satisfies readonly BookKeyFamily[];

const SERIES_FAMILIES = [
  "books",
  "readingQueue",
  "lists",
  "series",
  "seriesNotes",
  "statistics",
  "publisherCatalog",
  "characters",
  "delivery",
  "home",
] as const satisfies readonly BookKeyFamily[];

export const BOOK_CHANGE_EFFECTS = {
  created: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "statistics",
    "goals",
    "publisherCatalog",
    "publisherPicker",
    "genreDerived",
    "recentGenres",
    "tagAggregates",
    "tagPickers",
    "authorPickers",
    "delivery",
    "loans",
    "home",
  ],
  dedicationFavorited: ["books"],
  edited: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "statistics",
    "goals",
    "publisherCatalog",
    "publisherPicker",
    "genreDerived",
    "recentGenres",
    "authorPickers",
    "characters",
    "delivery",
    "loans",
    "notes",
    "quotes",
    "home",
  ],
  favorited: ["books", "lists", "series", "home"],
  listDuplicated: ["books", "lists"],
  listed: ["books", "lists", "statistics", "goals", "home"],
  listEdited: ["books", "lists", "goals", "home"],
  listRemoved: LIST_LIFECYCLE_FAMILIES,
  listRestored: LIST_LIFECYCLE_FAMILIES,
  loanChanged: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "statistics",
    "publisherCatalog",
    "genreDerived",
    "loans",
    "home",
  ],
  pagesCounted: ["books", "readingQueue", "lists", "series", "statistics", "home"],
  queueChanged: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "publisherCatalog",
    "genreDerived",
    "home",
  ],
  queueReordered: ["books", "readingQueue", "home"],
  readingChanged: READING_STATE_FAMILIES,
  removed: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "statistics",
    "goals",
    "publisherCatalog",
    "genreDerived",
    "recentGenres",
    "tagAggregates",
    "characters",
    "delivery",
    "loans",
    "notes",
    "quotes",
    "home",
    "trash",
  ],
  restored: [
    "books",
    "readingQueue",
    "lists",
    "series",
    "statistics",
    "goals",
    "publisherCatalog",
    "publisherPicker",
    "genreDerived",
    "recentGenres",
    "tagAggregates",
    "tagPickers",
    "authorPickers",
    "characters",
    "delivery",
    "loans",
    "notes",
    "quotes",
    "home",
    "trash",
  ],
  retitled: [
    "titledBooks",
    "titledQueue",
    "titledLists",
    "series",
    "statistics",
    "titledGoals",
    "titledPublishers",
    "titledCharacters",
    "delivery",
    "loans",
    "notes",
    "quotes",
    "home",
  ],
  seriesChanged: SERIES_FAMILIES,
  seriesCreated: ["series", "statistics"],
  seriesPlacementChanged: SERIES_FAMILIES,
  seriesRemoved: [...SERIES_FAMILIES, "trash"],
  seriesRestored: [...SERIES_FAMILIES, "trash"],
  statusChanged: READING_STATE_FAMILIES,
  tagged: ["books", "lists", "tagAggregates", "tagPickers"],
  thumbnailReady: ["books", "home"],
  wishlistOutdated: ["books", "wishlist"],
} as const satisfies Record<string, readonly BookKeyFamily[]>;

export type BookChange = keyof typeof BOOK_CHANGE_EFFECTS;

const READER_SOURCE_VIEWS = [
  matchesAnyKeyPrefix(
    characterKeys.all,
    characterKeys.groupOptionsScope(),
    seriesKeys.allCharactersScope(),
    seriesKeys.allReadingContextsScope(),
    timelineKeys.root,
    quoteKeys.overview,
  ),
  matchesNotesReaderContextKey,
  matchesTagAggregateKey,
] as const satisfies readonly QueryKeyMatcher[];

const READER_WINDOW_VIEWS = [
  matchesAnyKeyPrefix(
    characterKeys.allBookSummariesScope(),
    characterKeys.exploreSummaryScope(),
    relationshipKeys.all,
    seriesKeys.allCharactersScope(),
    seriesKeys.allReadingContextsScope(),
  ),
] as const satisfies readonly QueryKeyMatcher[];

const SERIES_PLACE_VIEWS = [
  ...READER_WINDOW_VIEWS,
  matchesAnyKeyPrefix(notesKeys.archivePart("series", "overview")),
] as const satisfies readonly QueryKeyMatcher[];

export const WITHDRAWN_READER_VIEWS: Partial<Record<BookChange, readonly QueryKeyMatcher[]>> = {
  created: READER_WINDOW_VIEWS,
  readingChanged: [...READER_SOURCE_VIEWS, matchesAnyKeyPrefix(relationshipKeys.all)],
  removed: [
    ...READER_WINDOW_VIEWS,
    matchesAnyKeyPrefix(
      characterKeys.allBooksScope(),
      characterKeys.allDetailsScope(),
      characterKeys.allFactsScope(),
      quoteKeys.overview,
    ),
    matchesNotesReaderContextKey,
  ],
  restored: READER_WINDOW_VIEWS,
  seriesPlacementChanged: SERIES_PLACE_VIEWS,
  seriesRemoved: SERIES_PLACE_VIEWS,
  seriesRestored: READER_WINDOW_VIEWS,
};
