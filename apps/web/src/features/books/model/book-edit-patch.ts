import type {
  BookDetailsView,
  BookView,
  EditBookGuard,
  EditBookGuardKey,
  ExpectedBookEdit,
  Nullable,
  UpdateBookInput,
} from "@app/shared";

import { collapseHorizontalSpaces, EDIT_BOOK_GUARD_KEYS, resolveEditGuardKeys } from "@app/shared";

import type { CreateBookFormValues } from "./create-book-form";

import { canAddToQueue } from "./book-reading-action";
import {
  ownershipUsesDelivery,
  ownershipUsesLoan,
  ownershipUsesPurchase,
  pruneStatusPayload,
} from "./book-status-fields";
import { bookViewToFormState } from "./book-view-to-form";
import { createBookFormDefaults } from "./create-book-form";
import { buildQueuePriorityPayload } from "./queue-priority";

export type BookEditBaseline = {
  guard: ExpectedBookEdit;
  values: BookEditValues;
};

export type BookEditValues = Omit<Partial<CreateBookFormValues>, "publisherId"> &
  Pick<UpdateBookInput, "publisherId">;

export type EditableBook = BookView & Pick<BookDetailsView, "editGuard">;

export type GuardedBookEdit = UpdateBookInput & { expectedEdit: ExpectedBookEdit };

type BookEditChange = { after: UpdateBookInput; before: BookEditValues };

type BookEditPatch =
  | { guardKeys: EditBookGuardKey[]; kind: "unguarded" }
  | { kind: "ready"; request: GuardedBookEdit }
  | { kind: "unchanged" };

export const BOOK_EDIT_FIELDS = {
  ageCategory: ["ageCategory"],
  authors: ["authors"],
  cover: ["coverMediaId"],
  dedication: ["dedication"],
  description: ["description"],
  favorite: ["isFavorite"],
  formats: ["formats"],
  genres: ["genres"],
  illustrator: ["illustrator"],
  isbn: ["isbn"],
  language: ["language"],
  lists: ["listIds", "newLists"],
  originalTitle: ["originalTitle"],
  ownership: ["ownershipStatus", "purchaseInfo", "deliveryInfo", "loanInfo"],
  publicationYear: ["publicationYear"],
  publisher: ["publisherId", "publisherName"],
  queue: [
    "addToReadingQueue",
    "queuePriority",
    "queuePriorityReason",
    "queuePriorityReasonCustomText",
    "queuePriorityTargetDate",
  ],
  reading: ["readingStatus", "readingProgress", "pagesCount"],
  seriesPlacement: ["bookType", "seriesId", "newSeries", "partNumber"],
  tags: ["tags"],
  title: ["title"],
  translator: ["translator"],
} as const satisfies Record<EditBookGuardKey, readonly (keyof BookEditValues)[]>;

const UNORDERED_FIELDS: ReadonlySet<keyof BookEditValues> = new Set<keyof BookEditValues>([
  "formats",
  "genres",
  "listIds",
  "newLists",
  "tags",
]);

const CLEARABLE_BLOCK_FIELDS = {
  delivery: [
    "deliveryService",
    "expectedDeliveryDate",
    "note",
    "orderDate",
    "orderNumber",
    "price",
    "storeName",
    "trackingNumber",
    "trackingUrl",
  ],
  loan: ["expectedReturnDate", "loanDate", "note"],
  purchase: ["currency", "expectedPrice", "note", "storeName", "storeUrl"],
  readingProgress: [
    "abandonedAt",
    "currentPage",
    "finishedAt",
    "impression",
    "note",
    "pausedAt",
    "rating",
    "startedAt",
  ],
} as const;

const GROUP_PATCHES = {
  ageCategory: ({ after }) => ({ ageCategory: after.ageCategory }),
  authors: ({ after }) => ({ authors: after.authors }),
  cover: ({ after }) => ({ coverMediaId: after.coverMediaId ?? null }),
  dedication: ({ after }) => ({ dedication: after.dedication ?? null }),
  description: ({ after }) => ({ description: after.description ?? null }),
  favorite: ({ after }) => ({ isFavorite: after.isFavorite }),
  formats: ({ after }) => ({ formats: after.formats ?? [] }),
  genres: ({ after }) => ({ genres: after.genres ?? [] }),
  illustrator: ({ after }) => ({ illustrator: after.illustrator ?? null }),
  isbn: ({ after }) => ({ isbn: after.isbn ?? null }),
  language: ({ after }) => ({ language: after.language }),
  lists: ({ after }) => ({
    listIds: after.listIds ?? [],
    newLists: isBlank(after.newLists) ? undefined : after.newLists,
  }),
  originalTitle: ({ after }) => ({ originalTitle: after.originalTitle ?? null }),
  ownership: ownershipPatch,
  publicationYear: ({ after }) => ({ publicationYear: after.publicationYear ?? null }),
  publisher: ({ after }) =>
    after.publisherName === undefined
      ? { publisherId: after.publisherId ?? null }
      : { publisherName: after.publisherName },
  queue: ({ after }) => ({
    addToReadingQueue: after.addToReadingQueue,
    queuePriority: after.queuePriority,
    queuePriorityReason: after.queuePriorityReason,
    queuePriorityReasonCustomText: after.queuePriorityReasonCustomText,
    queuePriorityTargetDate: after.queuePriorityTargetDate,
  }),
  reading: readingPatch,
  seriesPlacement: ({ after }) => ({
    bookType: after.bookType,
    newSeries: after.newSeries,
    partNumber: after.partNumber,
    seriesId: after.seriesId,
  }),
  tags: ({ after }) => ({ tags: after.tags ?? [] }),
  title: ({ after }) => ({ title: after.title }),
  translator: ({ after }) => ({ translator: after.translator ?? null }),
} satisfies Record<EditBookGuardKey, (change: BookEditChange) => UpdateBookInput>;

export function adoptEditGroups({
  baseline,
  fresh,
  guardKeys,
}: {
  baseline: BookEditBaseline;
  fresh: BookEditBaseline;
  guardKeys: readonly EditBookGuardKey[];
}): BookEditBaseline {
  const guard: ExpectedBookEdit = { ...baseline.guard };
  for (const guardKey of guardKeys) guard[guardKey] = fresh.guard[guardKey];
  return {
    guard,
    values: { ...baseline.values, ...pickEditGroups({ guardKeys, values: fresh.values }) },
  };
}

export function bookEditBaseline(book: EditableBook): BookEditBaseline {
  return {
    guard: { ...book.editGuard },
    values: { ...bookViewToFormState(book).values, coverMediaId: book.cover?.id ?? null },
  };
}

export function buildBookEditPatch({
  baseline,
  submitted,
}: {
  baseline: BookEditBaseline;
  submitted: UpdateBookInput;
}): BookEditPatch {
  const change: BookEditChange = {
    after: withoutHiddenFields(submitted),
    before: withoutHiddenFields(baseline.values),
  };
  const patch: UpdateBookInput = {};
  for (const guardKey of listChangedGuardKeys({ baseline: baseline.values, current: submitted })) {
    Object.assign(patch, GROUP_PATCHES[guardKey](change));
  }

  const guardKeys = resolveEditGuardKeys(patch);
  if (guardKeys.length === 0) return { kind: "unchanged" };

  const expectedEdit = expectedBookEdit({ guard: baseline.guard, input: patch });
  if (expectedEdit === null) return { guardKeys, kind: "unguarded" };
  return { kind: "ready", request: { ...patch, expectedEdit } };
}

export function expectedBookEdit({
  guard,
  input,
}: {
  guard: EditBookGuard | ExpectedBookEdit | undefined;
  input: UpdateBookInput;
}): Nullable<ExpectedBookEdit> {
  if (guard === undefined) return null;
  const expected: ExpectedBookEdit = {};
  for (const guardKey of resolveEditGuardKeys(input)) {
    const token = guard[guardKey];
    if (token === undefined) return null;
    expected[guardKey] = token;
  }
  return expected;
}

export function listChangedGuardKeys({
  baseline,
  current,
}: {
  baseline: BookEditValues;
  current: BookEditValues;
}): EditBookGuardKey[] {
  const before = withoutHiddenFields(baseline);
  const after = withoutHiddenFields(current);
  return EDIT_BOOK_GUARD_KEYS.filter((guardKey) =>
    BOOK_EDIT_FIELDS[guardKey].some((field) => {
      if (field === "coverMediaId" && after.coverMediaId === undefined) return false;
      return fieldSignature({ field, values: after }) !== fieldSignature({ field, values: before });
    }),
  );
}

export function pickEditGroups({
  guardKeys,
  values,
}: {
  guardKeys: readonly EditBookGuardKey[];
  values: BookEditValues;
}): Record<string, unknown> {
  return Object.fromEntries(
    guardKeys.flatMap((guardKey) =>
      BOOK_EDIT_FIELDS[guardKey].map((field) => [field, values[field]] as const),
    ),
  );
}

function clearedBlockFields<TField extends string>({
  after,
  before,
  fields,
}: {
  after: Partial<Record<TField, unknown>> | undefined;
  before: Partial<Record<TField, unknown>> | undefined;
  fields: readonly TField[];
}): Record<string, null> {
  return Object.fromEntries(
    fields
      .filter((field) => isBlank(after?.[field]) && !isBlank(before?.[field]))
      .map((field) => [field, null]),
  );
}

function comparable(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") {
    const text = collapseHorizontalSpaces(value);
    return text.length === 0 ? null : text;
  }
  if (Array.isArray(value)) return value.length === 0 ? null : value.map(comparable);
  if (typeof value !== "object") return value;
  const entries = Object.entries(value)
    .map(([key, item]) => [key, comparable(item)] as const)
    .filter(([, item]) => item !== null);
  if (entries.length === 0) return null;
  return [...entries].sort(([first], [second]) => first.localeCompare(second));
}

function fieldSignature({
  field,
  values,
}: {
  field: keyof BookEditValues;
  values: BookEditValues;
}): string {
  const value = values[field];
  if (UNORDERED_FIELDS.has(field) && Array.isArray(value)) {
    return signature([...value.map(signature)].sort());
  }
  return signature(value);
}

function isBlank(value: unknown): boolean {
  return comparable(value) === null;
}

function ownershipPatch({ after, before }: BookEditChange): UpdateBookInput {
  const { ownershipStatus } = after;
  if (ownershipStatus === undefined) return {};
  const statusChanged = ownershipStatus !== before.ownershipStatus;
  const patch: UpdateBookInput = statusChanged ? { ownershipStatus } : {};

  if (
    ownershipUsesDelivery(ownershipStatus) &&
    (statusChanged || signature(after.deliveryInfo) !== signature(before.deliveryInfo))
  ) {
    patch.deliveryInfo = {
      ...after.deliveryInfo,
      ...clearedBlockFields({
        after: after.deliveryInfo,
        before: before.deliveryInfo,
        fields: CLEARABLE_BLOCK_FIELDS.delivery,
      }),
    };
  }
  if (
    ownershipUsesLoan(ownershipStatus) &&
    (statusChanged || signature(after.loanInfo) !== signature(before.loanInfo))
  ) {
    patch.loanInfo = {
      ...after.loanInfo,
      ...clearedBlockFields({
        after: after.loanInfo,
        before: before.loanInfo,
        fields: CLEARABLE_BLOCK_FIELDS.loan,
      }),
    };
  }
  if (
    ownershipUsesPurchase(ownershipStatus) &&
    (statusChanged || signature(after.purchaseInfo) !== signature(before.purchaseInfo))
  ) {
    patch.purchaseInfo = {
      ...after.purchaseInfo,
      ...clearedBlockFields({
        after: after.purchaseInfo,
        before: before.purchaseInfo,
        fields: CLEARABLE_BLOCK_FIELDS.purchase,
      }),
    };
  }
  return patch;
}

function readingPatch({ after, before }: BookEditChange): UpdateBookInput {
  const patch: UpdateBookInput = {};
  if (signature(after.pagesCount) !== signature(before.pagesCount)) {
    patch.pagesCount = after.pagesCount ?? null;
  }
  if (after.readingStatus !== before.readingStatus) {
    patch.readingStatus = after.readingStatus;
    patch.readingProgress = after.readingProgress;
    return patch;
  }
  if (signature(after.readingProgress) !== signature(before.readingProgress)) {
    patch.readingProgress = {
      ...after.readingProgress,
      ...clearedBlockFields({
        after: after.readingProgress,
        before: before.readingProgress,
        fields: CLEARABLE_BLOCK_FIELDS.readingProgress,
      }),
    };
  }
  return patch;
}

function signature(value: unknown): string {
  return JSON.stringify(comparable(value));
}

function withoutHiddenFields<TValues extends BookEditValues>(values: TValues): TValues {
  const readingStatus = values.readingStatus ?? createBookFormDefaults.readingStatus;
  const placed =
    values.bookType === "series_part"
      ? values
      : { ...values, newSeries: undefined, partNumber: undefined, seriesId: undefined };
  return buildQueuePriorityPayload(
    pruneStatusPayload({
      ...placed,
      addToReadingQueue:
        values.addToReadingQueue === true &&
        canAddToQueue({ queued: false, status: readingStatus }),
      ownershipStatus: values.ownershipStatus ?? createBookFormDefaults.ownershipStatus,
      readingStatus,
    }),
  );
}
