import type { EditBookGuardKey } from "@app/shared";

import { EDIT_BOOK_GUARD_KEYS, EditBookGuardSchema } from "@app/shared";
import { describe, expect, it } from "vitest";

import type { BookWithRelations } from "../infrastructure/books.repository.js";

import { Prisma } from "../../../generated/prisma/client.js";
import { fakeOf } from "../../../test/fake.js";
import { assertBookEditGuard, buildBookEditGuard } from "./book-edit-guard.js";

type AuthorRow = BookWithRelations["authors"][number];
type ListRow = BookWithRelations["lists"][number];
type LoanRow = BookWithRelations["loans"][number];
type OrderItemRow = BookWithRelations["orderItems"][number];
type ProgressRow = NonNullable<BookWithRelations["readingProgress"]>;
type PurchaseRow = NonNullable<BookWithRelations["purchaseInfo"]>;
type TagRow = BookWithRelations["tags"][number];

const DAY = new Date("2026-12-01T00:00:00.000Z");
const NEXT_DAY = new Date("2026-12-02T00:00:00.000Z");

function authorRow(authorId: string): AuthorRow {
  return fakeOf<AuthorRow>({ authorId });
}

function bookRow(overrides: Partial<BookWithRelations> = {}): BookWithRelations {
  return fakeOf<BookWithRelations>({
    ageCategory: "not_specified",
    authors: [authorRow("author-a"), authorRow("author-b")],
    coverMediaId: null,
    dedication: null,
    description: null,
    formats: ["paper", "ebook"],
    genres: ["fantasy", "romance"],
    illustrator: null,
    isbn: null,
    isFavorite: false,
    isFavoriteDedication: false,
    language: "ukrainian",
    lists: [listRow("list-a"), listRow("list-b")],
    loans: [],
    orderItems: [],
    originalTitle: null,
    ownershipStatus: "none",
    pagesCount: 300,
    pagesCountUnavailable: false,
    partNumber: null,
    publicationYear: null,
    publisherId: null,
    purchaseInfo: null,
    queuePosition: null,
    queuePriority: null,
    queuePriorityReason: null,
    queuePriorityReasonCustomText: null,
    queuePriorityTargetDate: null,
    readingProgress: null,
    readingStatus: "not_started",
    seriesId: null,
    tags: [tagRow("tag-a"), tagRow("tag-b")],
    title: "Dune",
    translator: null,
    updatedAt: DAY,
    ...overrides,
  });
}

function changedKeys(
  before: BookWithRelations,
  after: BookWithRelations,
): readonly EditBookGuardKey[] {
  const previous = buildBookEditGuard(before);
  const next = buildBookEditGuard(after);
  return EDIT_BOOK_GUARD_KEYS.filter((guardKey) => previous[guardKey] !== next[guardKey]);
}

function listRow(listId: string): ListRow {
  return fakeOf<ListRow>({ listId });
}

function loanRow(overrides: Partial<LoanRow> = {}): LoanRow {
  return fakeOf<LoanRow>({
    contact: null,
    expectedReturnDate: null,
    id: "loan-a",
    loanContactId: "contact-a",
    loanDate: DAY,
    note: null,
    personName: "Olha",
    remindBeforeDays: null,
    remindToReturn: false,
    type: "lent",
    ...overrides,
  });
}

function orderItemRow({
  item = {},
  order = {},
  shipment = {},
}: {
  item?: Partial<OrderItemRow>;
  order?: Partial<OrderItemRow["order"]>;
  shipment?: Partial<NonNullable<OrderItemRow["shipment"]>>;
} = {}): OrderItemRow {
  return fakeOf<OrderItemRow>({
    cancelledAt: null,
    id: "item-a",
    order: fakeOf<OrderItemRow["order"]>({
      currency: "UAH",
      isFree: false,
      note: null,
      orderDate: DAY,
      orderNumber: null,
      storeName: "Yakaboo",
      ...order,
    }),
    orderId: "order-a",
    price: new Prisma.Decimal("250.00"),
    receivedAt: null,
    shipment: fakeOf<NonNullable<OrderItemRow["shipment"]>>({
      deliveryServiceId: null,
      deliveryServiceName: null,
      expectedDeliveryDate: null,
      id: "shipment-a",
      status: "ordered",
      trackingNumber: null,
      trackingUrl: null,
      ...shipment,
    }),
    ...item,
  });
}

function progressRow(overrides: Partial<ProgressRow> = {}): ProgressRow {
  return fakeOf<ProgressRow>({
    abandonedAt: null,
    currentPage: 40,
    finishedAt: null,
    impression: null,
    lastProgressUpdateAt: DAY,
    note: null,
    pausedAt: null,
    rating: null,
    startedAt: DAY,
    ...overrides,
  });
}

function purchaseRow(overrides: Partial<PurchaseRow> = {}): PurchaseRow {
  return fakeOf<PurchaseRow>({
    currency: "UAH",
    expectedPrice: new Prisma.Decimal("199.90"),
    note: null,
    purchasedAt: null,
    storeName: "Yakaboo",
    storeUrl: null,
    ...overrides,
  });
}

function tagRow(tagId: string): TagRow {
  return fakeOf<TagRow>({ tagId });
}

describe("buildBookEditGuard", () => {
  it("returns a valid opaque token for every guard key", () => {
    const guard = buildBookEditGuard(bookRow());

    expect(EditBookGuardSchema.parse(guard)).toEqual(guard);
    expect(guard.title).not.toContain("Dune");
  });

  it("keeps the tokens when set-like values are only reordered", () => {
    const reordered = bookRow({
      formats: ["ebook", "paper"],
      genres: ["romance", "fantasy"],
      lists: [listRow("list-b"), listRow("list-a")],
      tags: [tagRow("tag-b"), tagRow("tag-a")],
    });

    expect(changedKeys(bookRow(), reordered)).toEqual([]);
  });

  it("treats the author order as meaningful", () => {
    const reordered = bookRow({ authors: [authorRow("author-b"), authorRow("author-a")] });

    expect(changedKeys(bookRow(), reordered)).toEqual(["authors"]);
  });

  it("ignores values no edit depends on", () => {
    const before = bookRow({ queuePosition: 2, readingProgress: progressRow() });
    const after = bookRow({
      queuePosition: 5,
      readingProgress: progressRow({ lastProgressUpdateAt: NEXT_DAY }),
      updatedAt: NEXT_DAY,
    });

    expect(changedKeys(before, after)).toEqual([]);
  });

  it("normalizes decimals and an empty progress row", () => {
    const before = bookRow({ purchaseInfo: purchaseRow() });
    const after = bookRow({
      purchaseInfo: purchaseRow({ expectedPrice: new Prisma.Decimal("199.9") }),
      readingProgress: progressRow({ currentPage: null, startedAt: null }),
    });

    expect(changedKeys(before, after)).toEqual([]);
  });

  it.each<{ key: EditBookGuardKey; overrides: Partial<BookWithRelations> }>([
    { key: "title", overrides: { title: "Dune Messiah" } },
    { key: "originalTitle", overrides: { originalTitle: "Dune" } },
    { key: "description", overrides: { description: "Sand" } },
    { key: "cover", overrides: { coverMediaId: "media-a" } },
    { key: "illustrator", overrides: { illustrator: "John" } },
    { key: "translator", overrides: { translator: "Anna" } },
    { key: "isbn", overrides: { isbn: "9780441013593" } },
    { key: "ageCategory", overrides: { ageCategory: "adult" } },
    { key: "language", overrides: { language: "english" } },
    { key: "publicationYear", overrides: { publicationYear: 1965 } },
    { key: "formats", overrides: { formats: ["paper"] } },
    { key: "genres", overrides: { genres: ["fantasy"] } },
    { key: "authors", overrides: { authors: [authorRow("author-a")] } },
    { key: "publisher", overrides: { publisherId: "publisher-a" } },
    { key: "lists", overrides: { lists: [listRow("list-a")] } },
    { key: "tags", overrides: { tags: [] } },
    { key: "dedication", overrides: { dedication: "For you" } },
    { key: "dedication", overrides: { isFavoriteDedication: true } },
    { key: "favorite", overrides: { isFavorite: true } },
    { key: "reading", overrides: { readingStatus: "reading" } },
    { key: "reading", overrides: { pagesCount: 301 } },
    { key: "reading", overrides: { pagesCountUnavailable: true } },
    { key: "reading", overrides: { readingProgress: progressRow() } },
    { key: "seriesPlacement", overrides: { seriesId: "series-a" } },
    { key: "seriesPlacement", overrides: { partNumber: 2 } },
    { key: "ownership", overrides: { ownershipStatus: "owned" } },
    { key: "ownership", overrides: { purchaseInfo: purchaseRow() } },
    { key: "ownership", overrides: { loans: [loanRow()] } },
    { key: "ownership", overrides: { orderItems: [orderItemRow()] } },
    { key: "queue", overrides: { queuePosition: 1 } },
    { key: "queue", overrides: { queuePriority: "high" } },
    { key: "queue", overrides: { queuePriorityReason: "other" } },
    { key: "queue", overrides: { queuePriorityReasonCustomText: "Gift" } },
    { key: "queue", overrides: { queuePriorityTargetDate: DAY } },
  ])("changes only the $key token for $overrides", ({ key, overrides }) => {
    expect(changedKeys(bookRow(), bookRow(overrides))).toEqual([key]);
  });

  it("changes the queue token together with reading when the book gets closed", () => {
    expect(changedKeys(bookRow(), bookRow({ readingStatus: "finished" }))).toEqual([
      "reading",
      "queue",
    ]);
  });

  it.each<Partial<ProgressRow>>([
    { currentPage: 41 },
    { startedAt: NEXT_DAY },
    { finishedAt: DAY },
    { pausedAt: DAY },
    { abandonedAt: DAY },
    { rating: 9 },
    { note: "Slow start" },
    { impression: "Great" },
  ])("changes the reading token for progress %j", (progress) => {
    const before = bookRow({ readingProgress: progressRow() });
    const after = bookRow({ readingProgress: progressRow(progress) });

    expect(changedKeys(before, after)).toEqual(["reading"]);
  });

  it.each<Partial<LoanRow>>([
    { id: "loan-b" },
    { type: "borrowed_from_someone" },
    { personName: "Ivan" },
    { loanDate: NEXT_DAY },
    { expectedReturnDate: NEXT_DAY },
    { note: "Return soon" },
  ])("changes the ownership token for loan %j", (loan) => {
    const before = bookRow({ loans: [loanRow()] });
    const after = bookRow({ loans: [loanRow(loan)] });

    expect(changedKeys(before, after)).toEqual(["ownership"]);
  });

  it.each([
    { item: { id: "item-b" } },
    { item: { price: new Prisma.Decimal("260") } },
    { order: { currency: "EUR" } },
    { order: { orderDate: NEXT_DAY } },
    { shipment: { status: "in_transit" } },
    { shipment: { trackingNumber: "2045" } },
  ])("changes the ownership token for order $item $order $shipment", (change) => {
    const before = bookRow({ orderItems: [orderItemRow()] });
    const after = bookRow({ orderItems: [orderItemRow(change)] });

    expect(changedKeys(before, after)).toEqual(["ownership"]);
  });

  it("ignores received and cancelled order items", () => {
    const after = bookRow({
      orderItems: [
        orderItemRow({ item: { receivedAt: DAY } }),
        orderItemRow({ item: { cancelledAt: DAY } }),
      ],
    });

    expect(changedKeys(bookRow(), after)).toEqual([]);
  });
});

describe("assertBookEditGuard", () => {
  it("lets a quick favorite toggle through without a guard", () => {
    expect(() =>
      assertBookEditGuard({ book: bookRow(), input: { isFavorite: true } }),
    ).not.toThrow();
  });

  it("names every unguarded block when the guard is missing", () => {
    expect(() =>
      assertBookEditGuard({ book: bookRow(), input: { pagesCount: 10, title: "New" } }),
    ).toThrow(
      expect.objectContaining({
        code: "book_edit_guard_required",
        details: { missingKeys: ["title", "reading"] },
        status: 400,
      }),
    );
  });

  it("reports only the touched blocks that changed", () => {
    const expectedEdit = buildBookEditGuard(bookRow());
    const book = bookRow({ description: "Changed", isFavorite: true, title: "Changed" });

    expect(() =>
      assertBookEditGuard({ book, input: { expectedEdit, pagesCount: 310, title: "Mine" } }),
    ).toThrow(
      expect.objectContaining({
        code: "book_edit_conflict",
        details: { conflictKeys: ["title"] },
        status: 409,
      }),
    );
  });

  it("does not let confirmed losses bypass a stale reading guard", () => {
    const expectedEdit = buildBookEditGuard(bookRow());
    const book = bookRow({ readingStatus: "reading" });

    expect(() =>
      assertBookEditGuard({
        book,
        input: { confirmedLosses: ["rating"], expectedEdit, readingStatus: "want_to_read" },
      }),
    ).toThrow(expect.objectContaining({ details: { conflictKeys: ["reading"] } }));
  });

  it("accepts an untouched block that changed since the guard was read", () => {
    const expectedEdit = buildBookEditGuard(bookRow());
    const book = bookRow({ isFavorite: true, readingStatus: "reading" });

    expect(() =>
      assertBookEditGuard({ book, input: { expectedEdit, title: "Mine" } }),
    ).not.toThrow();
  });
});
