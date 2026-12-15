import type { Nullable } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { describe, expect, it } from "vitest";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import messages from "@/messages/uk.json";
import { waitFor } from "@/test-utils";

import type { RelationshipBookOption } from "./relationship-adapter";
import type { RelationshipScope } from "./relationship-scope";

import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";
import { useRelationshipFilterChips } from "./use-relationship-filter-chips";
import { useRelationshipListQuery } from "./use-relationship-list-query";

type ChipsSetup = {
  bookOptions?: Nullable<readonly RelationshipBookOption[]>;
  scope?: RelationshipScope;
  search: string;
};

const copy = messages.relationships;

const BOOK_OPTIONS: readonly RelationshipBookOption[] = [RELATIONSHIP_FIXTURE.book];

const SCOPES = {
  book: { bookId: RELATIONSHIP_FIXTURE.book.id, kind: "book" },
  characterGlobal: {
    characterId: RELATIONSHIP_FIXTURE.geralt.id,
    contextBookId: null,
    kind: "character",
  },
  characterInBook: {
    characterId: RELATIONSHIP_FIXTURE.geralt.id,
    contextBookId: RELATIONSHIP_FIXTURE.book.id,
    kind: "character",
  },
} as const satisfies Record<string, RelationshipScope>;

const REMOVAL_SEARCH = "relType=ally_of,friend_of&relStatus=ended&relCanon=false";

function chipLabelled(chips: ActiveFilterChip[], label: string): ActiveFilterChip {
  const chip = chips.find((candidate) => candidate.label === label);
  if (chip === undefined) throw new Error(`no chip labelled ${label}`);
  return chip;
}

function chipsFrom({
  bookOptions = BOOK_OPTIONS,
  scope = SCOPES.characterGlobal,
  search,
}: ChipsSetup) {
  const events: UrlUpdateEvent[] = [];
  const { result } = renderHook(
    () => {
      const query = useRelationshipListQuery(scope);
      return useRelationshipFilterChips({ bookOptions, query });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NextIntlClientProvider locale="uk" messages={messages}>
          <NuqsTestingAdapter
            hasMemory
            onUrlUpdate={(event) => events.push(event)}
            searchParams={search}
          >
            {children}
          </NuqsTestingAdapter>
        </NextIntlClientProvider>
      ),
    },
  );
  return { events, result };
}

function labelsFrom(setup: ChipsSetup): string[] {
  return chipsFrom(setup).result.current.map((chip) => chip.label);
}

function lastUrl(events: UrlUpdateEvent[]): Record<string, string> {
  const event = events.at(-1);
  if (event === undefined) throw new Error("no url update");
  return Object.fromEntries(event.searchParams);
}

function searchChip(query: string): string {
  return copy.groups.chips.search.replace("{query}", query);
}

describe("useRelationshipFilterChips labels", () => {
  it.each([
    { label: copy.categories.family, name: "category", search: "relCat=family" },
    { label: copy.types.ally_of, name: "type", search: "relType=ally_of" },
    { label: copy.statuses.ended, name: "status", search: "relStatus=ended" },
    { label: copy.filters.canonical.canonical, name: "canonical", search: "relCanon=true" },
    { label: copy.filters.canonical.nonCanonical, name: "non-canonical", search: "relCanon=false" },
    {
      label: RELATIONSHIP_FIXTURE.book.title,
      name: "known book",
      search: `relBook=${RELATIONSHIP_FIXTURE.book.id}`,
    },
    {
      label: messages.common.filters.unavailable.book,
      name: "unknown book",
      search: `relBook=${RELATIONSHIP_FIXTURE.secondBook.id}`,
    },
    {
      label: searchChip("Цірі Ґеральт"),
      name: "search with extra spaces",
      search: new URLSearchParams({ relQ: "  Цірі   Ґеральт  " }).toString(),
    },
    { label: searchChip("Ге"), name: "two-character search", search: "relQ=Ге" },
    {
      label: searchChip("ц".repeat(100)),
      name: "100-character search",
      search: `relQ=${"ц".repeat(100)}`,
    },
  ])("shows a single $name chip", ({ label, search }) => {
    expect(labelsFrom({ search })).toEqual([label]);
  });

  it("shows a loading book chip while the book options are not loaded", () => {
    expect(
      labelsFrom({ bookOptions: null, search: `relBook=${RELATIONSHIP_FIXTURE.book.id}` }),
    ).toEqual([messages.common.loading]);
  });

  it("names the book that narrows a character opened inside another book", () => {
    expect(
      labelsFrom({
        bookOptions: [RELATIONSHIP_FIXTURE.book, RELATIONSHIP_FIXTURE.secondBook],
        scope: SCOPES.characterInBook,
        search: `relBook=${RELATIONSHIP_FIXTURE.secondBook.id}`,
      }),
    ).toEqual([RELATIONSHIP_FIXTURE.secondBook.title]);
  });

  it("shows one chip for every category, type and status value", () => {
    expect(
      labelsFrom({
        search: "relCat=family,romantic&relType=ally_of,friend_of&relStatus=active,ended",
      }),
    ).toEqual([
      copy.categories.family,
      copy.categories.romantic,
      copy.types.ally_of,
      copy.types.friend_of,
      copy.statuses.active,
      copy.statuses.ended,
    ]);
  });
});

describe("useRelationshipFilterChips without a chip", () => {
  it.each([
    { name: "one character", relQ: "Ц" },
    { name: "one character between spaces", relQ: "  Ц  " },
    { name: "101 characters", relQ: "ц".repeat(101) },
  ])("shows no search chip for a query of $name", ({ relQ }) => {
    expect(labelsFrom({ search: new URLSearchParams({ relQ }).toString() })).toEqual([]);
  });

  it("shows no chip when only the sort is chosen", () => {
    expect(labelsFrom({ search: "tab=relationships&relSort=name_desc" })).toEqual([]);
  });

  it("shows no book chip inside a book list", () => {
    expect(
      labelsFrom({
        scope: SCOPES.book,
        search: `relBook=${RELATIONSHIP_FIXTURE.book.id}&relType=ally_of`,
      }),
    ).toEqual([copy.types.ally_of]);
  });
});

describe("useRelationshipFilterChips removal", () => {
  it.each([
    {
      label: copy.types.ally_of,
      remaining: { relCanon: "false", relStatus: "ended", relType: "friend_of" },
    },
    {
      label: copy.statuses.ended,
      remaining: { relCanon: "false", relType: "ally_of,friend_of" },
    },
    {
      label: copy.filters.canonical.nonCanonical,
      remaining: { relStatus: "ended", relType: "ally_of,friend_of" },
    },
  ])("removes only the $label value from the URL", async ({ label, remaining }) => {
    const { events, result } = chipsFrom({ search: REMOVAL_SEARCH });

    act(() => {
      chipLabelled(result.current, label).onRemove();
    });

    await waitFor(() => expect(lastUrl(events)).toEqual(remaining));
  });

  it("removes the search and keeps the filters", async () => {
    const { events, result } = chipsFrom({ search: `relQ=Цірі&${REMOVAL_SEARCH}` });

    act(() => {
      chipLabelled(result.current, searchChip("Цірі")).onRemove();
    });

    await waitFor(() =>
      expect(lastUrl(events)).toEqual({
        relCanon: "false",
        relStatus: "ended",
        relType: "ally_of,friend_of",
      }),
    );
  });

  it("removes the book and keeps the other filters", async () => {
    const { events, result } = chipsFrom({
      search: `relBook=${RELATIONSHIP_FIXTURE.book.id}&${REMOVAL_SEARCH}`,
    });

    act(() => {
      chipLabelled(result.current, RELATIONSHIP_FIXTURE.book.title).onRemove();
    });

    await waitFor(() =>
      expect(lastUrl(events)).toEqual({
        relCanon: "false",
        relStatus: "ended",
        relType: "ally_of,friend_of",
      }),
    );
  });
});
