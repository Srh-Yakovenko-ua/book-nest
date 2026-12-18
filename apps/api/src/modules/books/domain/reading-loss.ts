import type { Nullable, ReadingLossField } from "@app/shared";

import { ReadingLossFieldSchema } from "@app/shared";

import type { ReadingChangePatch } from "../infrastructure/books.repository.js";

export type ProtectedReadingValues = {
  impression: Nullable<string>;
  rating: Nullable<number>;
};

export type RequestedReadingValues = {
  impression?: Nullable<string>;
  rating?: Nullable<number>;
};

export function listReadingLosses({
  existing,
  patch,
  requested,
}: {
  existing: Nullable<ProtectedReadingValues>;
  patch: ReadingChangePatch;
  requested: RequestedReadingValues;
}): ReadingLossField[] {
  if (existing === null) {
    return [];
  }

  return ReadingLossFieldSchema.options.filter(
    (field) =>
      existing[field] !== null && patch.progress[field] === null && requested[field] !== null,
  );
}

export function listUnconfirmedLosses({
  confirmed,
  losses,
}: {
  confirmed: readonly ReadingLossField[];
  losses: readonly ReadingLossField[];
}): ReadingLossField[] {
  const confirmedFields = new Set(confirmed);
  return losses.filter((field) => !confirmedFields.has(field));
}
