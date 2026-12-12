import { describe, expect, it } from "vitest";

import { resolveBookCharactersAvailability } from "./book-characters-availability";

type AvailabilityInput = Parameters<typeof resolveBookCharactersAvailability>[0];

const ERROR = { kind: "error" } as const;
const PENDING = { kind: "pending" } as const;
const RETRYING = { kind: "retrying" } as const;

const POPULATED_BOOK: AvailabilityInput = {
  authoringCount: ready(2),
  hasRelationships: ready(true),
  mode: "list",
  visibleCount: ready(2),
};

function ready<Value>(value: Value) {
  return { kind: "ready", value } as const;
}

function resolve(overrides: Partial<AvailabilityInput>) {
  return resolveBookCharactersAvailability({ ...POPULATED_BOOK, ...overrides });
}

describe("resolveBookCharactersAvailability", () => {
  it.each([
    { canOpenMap: false, visibleCount: PENDING },
    { canOpenMap: false, visibleCount: ERROR },
    { canOpenMap: false, visibleCount: RETRYING },
    { canOpenMap: false, visibleCount: ready(0) },
    { canOpenMap: false, visibleCount: ready(1) },
    { canOpenMap: true, visibleCount: ready(2) },
    { canOpenMap: true, visibleCount: ready(3) },
  ])("answers canOpenMap $canOpenMap for $visibleCount", ({ canOpenMap, visibleCount }) => {
    expect(resolve({ visibleCount }).canOpenMap).toBe(canOpenMap);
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
    { authoringCount: PENDING, creation: "pending" },
    { authoringCount: ERROR, creation: "error" },
    { authoringCount: RETRYING, creation: "pending" },
    { authoringCount: ready(0), creation: "insufficient" },
    { authoringCount: ready(1), creation: "insufficient" },
    { authoringCount: ready(2), creation: "available" },
  ])(
    "answers creation $creation for authoring $authoringCount whatever the reader sees",
    ({ authoringCount, creation }) => {
      expect(resolve({ authoringCount, visibleCount: ready(1) }).creation).toBe(creation);
      expect(resolve({ authoringCount, visibleCount: ready(2) }).creation).toBe(creation);
    },
  );

  it.each([PENDING, ERROR, RETRYING, ready(0), ready(2)])(
    "shows the list in list mode for %o",
    (visibleCount) => {
      expect(resolve({ mode: "list", visibleCount }).content).toBe("list");
    },
  );

  it.each([
    { content: "pending", visibleCount: PENDING },
    { content: "error", visibleCount: ERROR },
    { content: "pending", visibleCount: RETRYING },
    { content: "list", visibleCount: ready(0) },
    { content: "list", visibleCount: ready(1) },
    { content: "openGraph", visibleCount: ready(2) },
  ])("answers $content in graph mode for $visibleCount", ({ content, visibleCount }) => {
    expect(resolve({ mode: "graph", visibleCount }).content).toBe(content);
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
