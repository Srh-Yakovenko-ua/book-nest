import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import type { BookCharactersControllerListParams } from "@/shared/api/generated/model";

import { makeCharacterSummary, makeCharacterSummaryPage } from "../model/characters.fixtures";
import { characterKeys } from "./character-keys";

const BOOK_ID = "3f7b0b7a-0a1a-4f0a-9b1a-0a1a4f0a9b1a";

const LIST_PARAMS: BookCharactersControllerListParams = { pageSize: 20, sort: "importance" };

function matchedKeys(client: QueryClient, queryKey: readonly unknown[]) {
  return client.getQueriesData({ queryKey }).map(([key]) => key);
}

function seededClient(): QueryClient {
  const client = new QueryClient();
  const page = makeCharacterSummaryPage([makeCharacterSummary()]);

  client.setQueryData(characterKeys.bookRoster(BOOK_ID, LIST_PARAMS), page);
  client.setQueryData(characterKeys.bookRosterInfinite(BOOK_ID, LIST_PARAMS), {
    pageParams: [1],
    pages: [page],
  });

  return client;
}

describe("characterKeys.bookSummary", () => {
  it("separates a spoiler-safe summary from the full one", () => {
    expect(characterKeys.bookSummary(BOOK_ID, { contextBookId: BOOK_ID })).not.toEqual(
      characterKeys.bookSummary(BOOK_ID, {}),
    );
  });

  it("separates two context books of the same roster book", () => {
    expect(characterKeys.bookSummary(BOOK_ID, { contextBookId: "first" })).not.toEqual(
      characterKeys.bookSummary(BOOK_ID, { contextBookId: "second" }),
    );
  });

  it("stays stable for the same context book", () => {
    expect(characterKeys.bookSummary(BOOK_ID, { contextBookId: "first" })).toEqual(
      characterKeys.bookSummary(BOOK_ID, { contextBookId: "first" }),
    );
  });
});

describe("characterKeys roster families", () => {
  it("keeps the finite and the infinite roster key apart for identical params", () => {
    expect(characterKeys.bookRoster(BOOK_ID, LIST_PARAMS)).not.toEqual(
      characterKeys.bookRosterInfinite(BOOK_ID, LIST_PARAMS),
    );
  });

  it("reaches only the finite entry from the finite write scope", () => {
    const client = seededClient();

    expect(matchedKeys(client, characterKeys.bookRosterFiniteScope(BOOK_ID))).toEqual([
      characterKeys.bookRoster(BOOK_ID, LIST_PARAMS),
    ]);
  });

  it("reaches only the infinite entry from the infinite write scope", () => {
    const client = seededClient();

    expect(matchedKeys(client, characterKeys.bookRosterInfiniteScope(BOOK_ID))).toEqual([
      characterKeys.bookRosterInfinite(BOOK_ID, LIST_PARAMS),
    ]);
  });

  it("reaches both families from the shared invalidation scope", () => {
    const client = seededClient();

    expect(matchedKeys(client, characterKeys.bookRosterScope(BOOK_ID))).toHaveLength(2);
  });

  it("leaves another book's roster untouched by either write scope", () => {
    const client = seededClient();

    expect(matchedKeys(client, characterKeys.bookRosterFiniteScope("other-book"))).toEqual([]);
    expect(matchedKeys(client, characterKeys.bookRosterInfiniteScope("other-book"))).toEqual([]);
  });
});

describe("characterKeys.customLabels", () => {
  it("sits inside the character scope a saved book character invalidates", () => {
    const client = new QueryClient();
    client.setQueryData(characterKeys.customLabels(), { roles: [], statuses: [] });

    expect(matchedKeys(client, characterKeys.all)).toEqual([characterKeys.customLabels()]);
  });
});

describe("characterKeys facts", () => {
  const SCOPE = { bookId: BOOK_ID, characterId: "char-1" };

  it("separates the facts of two books of the same character", () => {
    expect(characterKeys.factsInfinite({ ...SCOPE, q: "" })).not.toEqual(
      characterKeys.factsInfinite({ ...SCOPE, bookId: "other-book", q: "" }),
    );
  });

  it("separates two searches within the same book", () => {
    expect(characterKeys.factsInfinite({ ...SCOPE, q: "" })).not.toEqual(
      characterKeys.factsInfinite({ ...SCOPE, q: "silver" }),
    );
  });

  it("reaches every search of the book from the facts scope and nothing of another book", () => {
    const client = new QueryClient();
    const page = { items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 };
    client.setQueryData(characterKeys.factsInfinite({ ...SCOPE, q: "" }), page);
    client.setQueryData(characterKeys.factsInfinite({ ...SCOPE, q: "silver" }), page);
    client.setQueryData(
      characterKeys.factsInfinite({ ...SCOPE, bookId: "other-book", q: "" }),
      page,
    );
    client.setQueryData(
      characterKeys.factsInfinite({ ...SCOPE, characterId: "char-2", q: "" }),
      page,
    );

    expect(matchedKeys(client, characterKeys.factsScope(SCOPE))).toEqual([
      characterKeys.factsInfinite({ ...SCOPE, q: "" }),
      characterKeys.factsInfinite({ ...SCOPE, q: "silver" }),
    ]);
  });
});

describe("characterKeys character-wide facts scopes", () => {
  const OTHER_BOOK_ID = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
  const PAGE = { items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 };
  const FACTS_KEYS = {
    aggregateAll: characterKeys.factsAggregate("char-1", { bookId: null, q: "" }),
    aggregateBook: characterKeys.factsAggregate("char-1", { bookId: BOOK_ID, q: "silver" }),
    bookFacts: characterKeys.factsInfinite({ bookId: BOOK_ID, characterId: "char-1", q: "" }),
    otherBookFacts: characterKeys.factsInfinite({
      bookId: OTHER_BOOK_ID,
      characterId: "char-1",
      q: "",
    }),
    otherCharacterAggregate: characterKeys.factsAggregate("char-2", { bookId: null, q: "" }),
    otherCharacterFacts: characterKeys.factsInfinite({
      bookId: BOOK_ID,
      characterId: "char-2",
      q: "",
    }),
    otherCharacterTotal: characterKeys.factsTotal({ bookId: BOOK_ID, characterId: "char-2" }),
    otherTotal: characterKeys.factsTotal({ bookId: OTHER_BOOK_ID, characterId: "char-1" }),
    total: characterKeys.factsTotal({ bookId: BOOK_ID, characterId: "char-1" }),
  };

  function seededFactsClient(): QueryClient {
    const client = new QueryClient();
    for (const key of Object.values(FACTS_KEYS)) client.setQueryData(key, PAGE);
    return client;
  }

  it("keeps the aggregate of all books apart from a book-filtered or searched aggregate", () => {
    expect(FACTS_KEYS.aggregateAll).not.toEqual(
      characterKeys.factsAggregate("char-1", { bookId: BOOK_ID, q: "" }),
    );
    expect(FACTS_KEYS.aggregateAll).not.toEqual(
      characterKeys.factsAggregate("char-1", { bookId: null, q: "silver" }),
    );
  });

  it.each([
    {
      expected: [
        FACTS_KEYS.aggregateAll,
        FACTS_KEYS.aggregateBook,
        FACTS_KEYS.bookFacts,
        FACTS_KEYS.otherBookFacts,
      ],
      name: "factsCharacterScope",
      scope: characterKeys.factsCharacterScope("char-1"),
    },
    {
      expected: [FACTS_KEYS.total, FACTS_KEYS.otherTotal],
      name: "factsTotalCharacterScope",
      scope: characterKeys.factsTotalCharacterScope("char-1"),
    },
    {
      expected: [
        FACTS_KEYS.aggregateAll,
        FACTS_KEYS.aggregateBook,
        FACTS_KEYS.bookFacts,
        FACTS_KEYS.otherBookFacts,
        FACTS_KEYS.otherCharacterAggregate,
        FACTS_KEYS.otherCharacterFacts,
      ],
      name: "allFactsScope",
      scope: characterKeys.allFactsScope(),
    },
  ])("$name reaches exactly its facts entries", ({ expected, scope }) => {
    const matched = matchedKeys(seededFactsClient(), scope);

    expect(matched).toEqual(expect.arrayContaining<QueryKey>(expected));
    expect(matched).toHaveLength(expected.length);
  });

  it("starts every facts key at the characters API root", () => {
    expect(Object.values(FACTS_KEYS).map((key) => key[0])).toEqual(
      Object.values(FACTS_KEYS).map(() => "/api/characters"),
    );
  });
});
