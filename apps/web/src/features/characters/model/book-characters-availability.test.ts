import { describe, expect, it } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";

import {
  resolveBookCharactersAvailability,
  toConfirmedCount,
  toRelationshipVisibility,
} from "./book-characters-availability";

type AvailabilityInput = Parameters<typeof resolveBookCharactersAvailability>[0];

const ERROR = { kind: "error" } as const;
const PENDING = { kind: "pending" } as const;
const RETRYING = { kind: "retrying" } as const;

const POPULATED_BOOK: AvailabilityInput = {
  confirmedCount: ready(2),
  hasRelationships: ready(true),
  mode: "list",
  rosterVisibility: "visible",
  visibleCount: ready(2),
};

const READING_PROGRESS = {
  abandonedAt: null,
  currentPage: 120,
  finishedAt: null,
  impression: null,
  lastProgressUpdateAt: null,
  note: null,
  pausedAt: null,
  rating: null,
  startedAt: null,
};

function ready<Value>(value: Value) {
  return { kind: "ready", value } as const;
}

function resolve(overrides: Partial<AvailabilityInput>) {
  return resolveBookCharactersAvailability({ ...POPULATED_BOOK, ...overrides });
}

describe("resolveBookCharactersAvailability", () => {
  it.each([
    { canOpenMap: false, confirmedCount: PENDING },
    { canOpenMap: false, confirmedCount: ERROR },
    { canOpenMap: false, confirmedCount: RETRYING },
    { canOpenMap: false, confirmedCount: ready(0) },
    { canOpenMap: true, confirmedCount: ready(1) },
    { canOpenMap: true, confirmedCount: ready(2) },
  ])(
    "answers canOpenMap $canOpenMap for $confirmedCount whatever count is still on screen",
    ({ canOpenMap, confirmedCount }) => {
      expect(resolve({ confirmedCount, visibleCount: ready(0) }).canOpenMap).toBe(canOpenMap);
      expect(resolve({ confirmedCount, visibleCount: ready(2) }).canOpenMap).toBe(canOpenMap);
    },
  );

  it("offers the map to a book whose characters have no relationships", () => {
    expect(resolve({ hasRelationships: ready(false) }).canOpenMap).toBe(true);
  });

  it("keeps two characters as the threshold of a relationship when one is enough for the map", () => {
    const { canOpenMap, creation } = resolve({
      confirmedCount: ready(1),
      visibleCount: ready(1),
    });

    expect({ canOpenMap, creation }).toEqual({ canOpenMap: true, creation: "insufficient" });
  });

  it.each([
    { hasRelationships: ready(true), toolbar: "pending", visibleCount: PENDING },
    { hasRelationships: ready(false), toolbar: "visible", visibleCount: ERROR },
    { hasRelationships: ready(true), toolbar: "visible", visibleCount: RETRYING },
    { hasRelationships: ready(false), toolbar: "visible", visibleCount: RETRYING },
    { hasRelationships: ready(false), toolbar: "visible", visibleCount: ready(1) },
    { hasRelationships: ready(true), toolbar: "visible", visibleCount: ready(0) },
    { hasRelationships: ready(false), toolbar: "hidden", visibleCount: ready(0) },
    { hasRelationships: PENDING, toolbar: "hidden", visibleCount: ready(0) },
    { hasRelationships: ERROR, toolbar: "hidden", visibleCount: ready(0) },
    { hasRelationships: RETRYING, toolbar: "hidden", visibleCount: ready(0) },
  ])(
    "keeps the toolbar $toolbar for $visibleCount with relationships $hasRelationships",
    ({ hasRelationships, toolbar, visibleCount }) => {
      expect(resolve({ hasRelationships, visibleCount }).toolbar).toBe(toolbar);
    },
  );

  it.each([
    { creation: "pending", visibleCount: PENDING },
    { creation: "error", visibleCount: ERROR },
    { creation: "pending", visibleCount: RETRYING },
    { creation: "insufficient", visibleCount: ready(0) },
    { creation: "insufficient", visibleCount: ready(1) },
    { creation: "available", visibleCount: ready(2) },
  ])(
    "answers creation $creation for $visibleCount in a fully visible roster",
    ({ creation, visibleCount }) => {
      expect(resolve({ rosterVisibility: "visible", visibleCount }).creation).toBe(creation);
    },
  );

  it.each([
    { creation: "pending", visibleCount: PENDING },
    { creation: "error", visibleCount: ERROR },
    { creation: "pending", visibleCount: RETRYING },
    { creation: "available", visibleCount: ready(0) },
    { creation: "available", visibleCount: ready(1) },
    { creation: "available", visibleCount: ready(2) },
  ])(
    "answers creation $creation for $visibleCount within the reading scope without claiming a missing character",
    ({ creation, visibleCount }) => {
      expect(resolve({ rosterVisibility: "partially-hidden", visibleCount }).creation).toBe(
        creation,
      );
    },
  );

  it.each([PENDING, ERROR, RETRYING, ready(0), ready(2)])(
    "shows the list in list mode for %o",
    (visibleCount) => {
      expect(resolve({ mode: "list", visibleCount }).content).toBe("list");
    },
  );

  it.each([
    { confirmedCount: PENDING, content: "pending" },
    { confirmedCount: ERROR, content: "error" },
    { confirmedCount: RETRYING, content: "pending" },
    { confirmedCount: ready(0), content: "list" },
    { confirmedCount: ready(1), content: "openGraph" },
    { confirmedCount: ready(2), content: "openGraph" },
  ])("answers $content in graph mode for $confirmedCount", ({ confirmedCount, content }) => {
    expect(resolve({ confirmedCount, mode: "graph" }).content).toBe(content);
  });

  it.each([
    { content: "relationships", hasRelationships: ready(false), visibleCount: PENDING },
    { content: "relationships", hasRelationships: ready(false), visibleCount: ERROR },
    { content: "relationships", hasRelationships: ready(false), visibleCount: RETRYING },
    { content: "relationships", hasRelationships: ready(false), visibleCount: ready(1) },
    { content: "relationships", hasRelationships: ready(true), visibleCount: ready(0) },
    { content: "pending", hasRelationships: PENDING, visibleCount: ready(0) },
    { content: "error", hasRelationships: ERROR, visibleCount: ready(0) },
    { content: "pending", hasRelationships: RETRYING, visibleCount: ready(0) },
    { content: "list", hasRelationships: ready(false), visibleCount: ready(0) },
  ])(
    "answers $content in relationships mode for $visibleCount with relationships $hasRelationships",
    ({ content, hasRelationships, visibleCount }) => {
      expect(resolve({ hasRelationships, mode: "relationships", visibleCount }).content).toBe(
        content,
      );
    },
  );
});

describe("toRelationshipVisibility", () => {
  it("treats the relationships of a book not yet finished as partially hidden", () => {
    expect(toRelationshipVisibility(makeBookView({ readingProgress: READING_PROGRESS }))).toBe(
      "partially-hidden",
    );
    expect(toRelationshipVisibility(makeBookView({ readingProgress: null }))).toBe(
      "partially-hidden",
    );
  });

  it("shows every relationship of a finished book", () => {
    const finished = makeBookView({
      readingProgress: { ...READING_PROGRESS, finishedAt: "2026-02-10" },
    });

    expect(toRelationshipVisibility(finished)).toBe("visible");
  });
});

describe("toConfirmedCount", () => {
  it.each([
    { confirmed: ready(1), count: ready(1), isPlaceholderData: false, isRefetchError: false },
    { confirmed: ready(0), count: ready(0), isPlaceholderData: false, isRefetchError: false },
    { confirmed: PENDING, count: PENDING, isPlaceholderData: false, isRefetchError: false },
    { confirmed: ERROR, count: ERROR, isPlaceholderData: false, isRefetchError: false },
    { confirmed: ERROR, count: ready(2), isPlaceholderData: false, isRefetchError: true },
    { confirmed: PENDING, count: ready(2), isPlaceholderData: true, isRefetchError: false },
  ])(
    "answers $confirmed for $count with placeholder $isPlaceholderData and failed refetch $isRefetchError",
    ({ confirmed, ...input }) => {
      expect(toConfirmedCount(input)).toEqual(confirmed);
    },
  );
});
