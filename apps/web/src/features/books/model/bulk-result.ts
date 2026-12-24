import type { BookView } from "@app/shared";

import { normalizeName } from "@app/shared";

import type { ListDraft } from "./book-organization-fields";

export type IsAsRequested = (book: BookView) => boolean;

export const bulkAsRequested = {
  favorite:
    (isFavorite: boolean): IsAsRequested =>
    (book) =>
      book.isFavorite === isFavorite,
  listed:
    ({ listIds, newLists }: { listIds: string[]; newLists: ListDraft[] }): IsAsRequested =>
    ({ lists }) =>
      newLists.length === 0 && listIds.every((listId) => lists.some(({ id }) => id === listId)),
  ownership:
    (ownershipStatus: BookView["ownershipStatus"]): IsAsRequested =>
    (book) =>
      book.ownershipStatus === ownershipStatus,
  queued: (book: BookView) => book.isInReadingQueue,
  readingStatus:
    (readingStatus: BookView["readingStatus"]): IsAsRequested =>
    (book) =>
      book.readingStatus === readingStatus,
  tagged: (tagNames: string[]): IsAsRequested => {
    const requested = tagNames.map(normalizeName);
    return ({ tags }) => {
      const present = new Set(tags.map(({ name }) => normalizeName(name)));
      return requested.every((name) => present.has(name));
    };
  },
  unlisted:
    (listId: string): IsAsRequested =>
    ({ lists }) =>
      lists.every(({ id }) => id !== listId),
} as const;
