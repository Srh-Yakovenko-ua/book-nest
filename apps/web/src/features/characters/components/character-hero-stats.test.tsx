import "@testing-library/jest-dom/vitest";
import type { Nullable } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCharacterRelationshipSummary } from "@/features/character-relationships/api/use-character-relationship-summary";
import { makeRelationshipGroupsPage } from "@/features/character-relationships/model/relationships.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { HeroStatValue } from "../model/character-hero-stat";

import { useCharacterFactsSummary } from "../api/character-facts-summary";
import { CharacterHeroStats } from "./character-hero-stats";

const stats = messages.characters.page.hub.stats;
const loading = messages.common.loading;

type StatsCallbacks = {
  onOpenAppearances: () => void;
  onOpenFacts: Nullable<() => void>;
  onOpenNotes: () => void;
  onOpenRelationships: () => void;
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToFacts: () => Promise<Response>;
let respondToRelationships: () => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function showStats({
  appearancesCount = 2,
  notes = { count: 1, kind: "count" },
  withFacts = true,
}: { appearancesCount?: number; notes?: HeroStatValue; withFacts?: boolean } = {}) {
  const callbacks = {
    onOpenAppearances: vi.fn(),
    onOpenFacts: withFacts ? vi.fn() : null,
    onOpenNotes: vi.fn(),
    onOpenRelationships: vi.fn(),
  };
  renderWithProviders(
    <StatsHarness appearancesCount={appearancesCount} callbacks={callbacks} notes={notes} />,
  );
  return callbacks;
}

function StatsHarness({
  appearancesCount,
  callbacks,
  notes,
}: {
  appearancesCount: number;
  callbacks: StatsCallbacks;
  notes: HeroStatValue;
}) {
  const facts = useCharacterFactsSummary("char-1");
  const relationships = useCharacterRelationshipSummary({
    characterId: "char-1",
    contextBookId: null,
    kind: "character",
  });

  return (
    <CharacterHeroStats
      appearancesCount={appearancesCount}
      facts={facts}
      notes={{ onOpen: callbacks.onOpenNotes, value: notes }}
      onOpenAppearances={callbacks.onOpenAppearances}
      onOpenFacts={callbacks.onOpenFacts}
      onOpenRelationships={callbacks.onOpenRelationships}
      relationships={relationships}
    />
  );
}

beforeEach(() => {
  respondToFacts = () =>
    Promise.resolve(
      jsonResponse({ items: [], page: 1, pagesCount: 1, pageSize: 20, totalCount: 3 }),
    );
  respondToRelationships = () =>
    Promise.resolve(
      jsonResponse(makeRelationshipGroupsPage([], { relationshipCount: 5, totalCount: 2 })),
    );

  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/characters/char-1/facts") return respondToFacts();
    if (url.pathname.startsWith("/api/character-relationships")) return respondToRelationships();
    return Promise.reject(new Error(`unexpected ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterHeroStats counts", () => {
  it("counts the books, facts, characters, relationships and notes", async () => {
    showStats();

    expect(await screen.findByRole("button", { name: "3 факти" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2 книги" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "2 персонажі" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5 зв’язків" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 нотатка" })).toBeInTheDocument();
  });

  it("marks a count that is still loading without a number", () => {
    respondToFacts = () => new Promise<Response>(() => {});
    showStats();

    expect(
      screen.getByRole("button", { name: `${loading} ${stats.unknown.facts}` }),
    ).toBeInTheDocument();
  });

  it("marks a count that failed to load apart from one still loading", async () => {
    respondToFacts = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    showStats();

    expect(
      await screen.findByRole("button", { name: `— ${stats.unavailable.facts}` }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: `${loading} ${stats.unknown.facts}` }),
    ).not.toBeInTheDocument();
  });

  it("marks failed relationship counts on both of their stats", async () => {
    respondToRelationships = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    showStats();

    expect(
      await screen.findByRole("button", { name: `— ${stats.unavailable.characters}` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `— ${stats.unavailable.relationships}` }),
    ).toBeInTheDocument();
  });

  it("shows the notes state it is given", () => {
    showStats({ notes: { kind: "error" } });

    expect(
      screen.getByRole("button", { name: `— ${stats.unavailable.notes}` }),
    ).toBeInTheDocument();
  });
});

describe("CharacterHeroStats navigation", () => {
  it("opens the books tab from the books stat", async () => {
    const callbacks = showStats();

    await userEvent.click(screen.getByRole("button", { name: "2 книги" }));

    expect(callbacks.onOpenAppearances).toHaveBeenCalledTimes(1);
  });

  it("opens the facts tab from the facts stat", async () => {
    const callbacks = showStats();

    await userEvent.click(await screen.findByRole("button", { name: "3 факти" }));

    expect(callbacks.onOpenFacts).toHaveBeenCalledTimes(1);
  });

  it("opens the relationships tab from the characters and relationships stats", async () => {
    const callbacks = showStats();

    await userEvent.click(await screen.findByRole("button", { name: "2 персонажі" }));
    await userEvent.click(screen.getByRole("button", { name: "5 зв’язків" }));

    expect(callbacks.onOpenRelationships).toHaveBeenCalledTimes(2);
  });

  it("opens the notes tab from the notes stat", async () => {
    const callbacks = showStats();

    await userEvent.click(screen.getByRole("button", { name: "1 нотатка" }));

    expect(callbacks.onOpenNotes).toHaveBeenCalledTimes(1);
  });

  it("offers no books or facts navigation to a character in no book", async () => {
    showStats({ appearancesCount: 0, withFacts: false });

    await screen.findByRole("button", { name: "2 персонажі" });
    expect(screen.queryByRole("button", { name: /книг/u })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /факт/u })).not.toBeInTheDocument();
    expect(
      screen.getByText(`. ${messages.characters.facts.noAppearances.title}`),
    ).toBeInTheDocument();
  });
});
