import type { Nullable } from "@app/shared";
import type { FieldErrors } from "react-hook-form";

import type { CreateBookFormValues } from "./create-book-form";

import {
  ownershipUsesDelivery,
  ownershipUsesLoan,
  readingProgressFieldsFor,
} from "./book-status-fields";

const RENDERED_FIELDS = [
  "authors",
  "dedication",
  "deliveryInfo.currency",
  "deliveryInfo.deliveryService",
  "deliveryInfo.expectedDeliveryDate",
  "deliveryInfo.note",
  "deliveryInfo.orderDate",
  "deliveryInfo.orderNumber",
  "deliveryInfo.price",
  "deliveryInfo.storeName",
  "deliveryInfo.trackingNumber",
  "deliveryInfo.trackingUrl",
  "description",
  "genres",
  "illustrator",
  "isbn",
  "listIds",
  "loanInfo.expectedReturnDate",
  "loanInfo.loanDate",
  "loanInfo.note",
  "loanInfo.personName",
  "newSeries",
  "originalTitle",
  "pagesCount",
  "partNumber",
  "publicationYear",
  "publisherName",
  "queuePriorityReasonCustomText",
  "queuePriorityTargetDate",
  "readingProgress.abandonedAt",
  "readingProgress.currentPage",
  "readingProgress.finishedAt",
  "readingProgress.impression",
  "readingProgress.note",
  "readingProgress.pausedAt",
  "readingProgress.rating",
  "readingProgress.startedAt",
  "seriesId",
  "tags",
  "title",
  "translator",
] as const;

export type BookErrorField = (typeof RENDERED_FIELDS)[number];

const RENAMED_FIELDS = [
  { field: "loanInfo.loanContactId", path: "loanInfo.personName" },
  { field: "newLists", path: "listIds" },
  { field: "publisherId", path: "publisherName" },
] as const satisfies readonly { field: string; path: BookErrorField }[];

const PROGRESS_PREFIX = "readingProgress.";

export function bookErrorFieldOf({
  field,
  values,
}: {
  field: string;
  values: CreateBookFormValues;
}): Nullable<BookErrorField> {
  const path =
    RENAMED_FIELDS.find((renamed) => isWithin({ field, path: renamed.field }))?.path ??
    RENDERED_FIELDS.find((rendered) => isWithin({ field, path: rendered }));
  return path !== undefined && isShown({ path, values }) ? path : null;
}

export function firstErrorMessage(error: object | undefined): string | undefined {
  if (error === undefined) return undefined;
  if ("message" in error && typeof error.message === "string") return error.message;
  if ("type" in error && typeof error.type === "string") return undefined;
  for (const nested of Object.values(error) as unknown[]) {
    if (typeof nested !== "object" || nested === null) continue;
    const message = firstErrorMessage(nested);
    if (message !== undefined) return message;
  }
  return undefined;
}

export function hasErrorWithoutField({
  errors,
  values,
}: {
  errors: FieldErrors<CreateBookFormValues>;
  values: CreateBookFormValues;
}): boolean {
  return listErrorPaths(errors).some((field) => bookErrorFieldOf({ field, values }) === null);
}

function isShown({
  path,
  values,
}: {
  path: BookErrorField;
  values: CreateBookFormValues;
}): boolean {
  if (path === "newSeries" || path === "partNumber" || path === "seriesId") {
    return values.bookType === "series_part";
  }
  if (path.startsWith("deliveryInfo.")) {
    return ownershipUsesDelivery(values.ownershipStatus ?? "none");
  }
  if (path.startsWith("loanInfo.")) return ownershipUsesLoan(values.ownershipStatus ?? "none");
  if (path.startsWith(PROGRESS_PREFIX)) {
    return readingProgressFieldsFor(values.readingStatus ?? "not_started").some(
      (progressField) => path === `${PROGRESS_PREFIX}${progressField}`,
    );
  }
  if (path === "queuePriorityReasonCustomText") {
    return values.addToReadingQueue === true && values.queuePriorityReason === "other";
  }
  if (path === "queuePriorityTargetDate") return values.addToReadingQueue === true;
  return true;
}

function isWithin({ field, path }: { field: string; path: string }): boolean {
  return field === path || field.startsWith(`${path}.`);
}

function listErrorPaths(errors: object, prefix = ""): string[] {
  return Object.entries(errors).flatMap(([key, error]: [string, unknown]) => {
    if (typeof error !== "object" || error === null) return [];
    const path = `${prefix}${key}`;
    if ("type" in error && typeof error.type === "string") return [path];
    return listErrorPaths(error, `${path}.`);
  });
}
