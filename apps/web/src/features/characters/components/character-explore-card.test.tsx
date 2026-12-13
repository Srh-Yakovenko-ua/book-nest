import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterBookExploreSummaryView } from "@app/shared";
import type { ReactNode } from "react";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CharacterRailScope } from "../model/character-rail-scope";

import { characterKeys } from "../api/character-keys";
import { useCharacterExploreSummary } from "../api/use-character-explore-summary";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
} from "../model/characters.fixtures";
import { CharacterExploreCard } from "./character-explore-card";

const push = vi.fn<(href: string) => void>();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const explore = messages.characters.page.hub.explore;

const PERSON = /Навколо персонажа/u;
const TREE = /Родинне дерево/u;

const BOTH = { canExploreFamilyTree: true, canExplorePerson: true };
const NEITHER = { canExploreFamilyTree: false, canExplorePerson: false };
const ONLY_PERSON = { canExploreFamilyTree: false, canExplorePerson: true };
const ONLY_TREE = { canExploreFamilyTree: true, canExplorePerson: false };

const GLOBAL: CharacterRailScope = { kind: "global" };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToSummary: () => Promise<Response>;

function appearanceIn(
  id: string,
  title: string,
  series: BookCharacterView["book"]["series"] = null,
): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id, series, title }),
    bookId: id,
    id: `appearance-${id}`,
  });
}

function bookScopeOf(appearance: BookCharacterView): CharacterRailScope {
  return { appearance, kind: "book" };
}

const wish = appearanceIn("book-1", "Останнє бажання");
const sword = appearanceIn("book-2", "Меч призначення");
const blood = appearanceIn("book-3", "Кров ельфів", {
  id: "series-witcher",
  name: "Відьмак",
  partNumber: 3,
});

function ExploreCardHarness({
  appearances,
  scope,
}: {
  appearances: BookCharacterView[];
  scope: CharacterRailScope;
}) {
  const summary = useCharacterExploreSummary({ characterId: "char-1" });

  return (
    <CharacterExploreCard
      appearances={appearances}
      characterId="char-1"
      scope={scope}
      summary={summary}
    />
  );
}

function exploreIn(
  { bookId }: BookCharacterView,
  graph: CharacterBookExploreSummaryView["graph"],
): CharacterBookExploreSummaryView {
  return makeCharacterBookExploreSummary({ bookId, graph });
}

function failedResponse(): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify({ message: "boom" }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    }),
  );
}

function serveSummary(...books: CharacterBookExploreSummaryView[]) {
  respondToSummary = () =>
    Promise.resolve(
      new Response(JSON.stringify({ books, characterId: "char-1" }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
}

function showCard({
  appearances = [wish, sword],
  scope = GLOBAL,
}: { appearances?: BookCharacterView[]; scope?: CharacterRailScope } = {}) {
  return renderWithProviders(<ExploreCardHarness appearances={appearances} scope={scope} />);
}

beforeEach(() => {
  serveSummary(exploreIn(wish, BOTH), exploreIn(sword, BOTH));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname === "/api/characters/char-1/explore-summary") return respondToSummary();
    return Promise.reject(new Error(`unexpected fetch: ${pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterExploreCard across all books", () => {
  it("links the map and the tree straight to the only suitable book", async () => {
    serveSummary(exploreIn(wish, NEITHER), exploreIn(sword, BOTH));
    showCard();

    expect(await screen.findByRole("link", { name: PERSON })).toHaveAttribute(
      "href",
      "/books/book-2/characters/graph?characterId=char-1",
    );
    expect(screen.getByRole("link", { name: TREE })).toHaveAttribute(
      "href",
      "/books/book-2/characters/graph?characterId=char-1&view=tree",
    );
  });

  it("judges the map and the tree by their own books", async () => {
    serveSummary(exploreIn(wish, ONLY_PERSON), exploreIn(sword, BOTH));
    showCard();

    expect(await screen.findByRole("button", { name: PERSON })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: TREE })).toHaveAttribute(
      "href",
      "/books/book-2/characters/graph?characterId=char-1&view=tree",
    );
  });

  it.each([
    { graph: ONLY_PERSON, missing: TREE, name: "the tree", shown: PERSON },
    { graph: ONLY_TREE, missing: PERSON, name: "the map", shown: TREE },
  ])("leaves out $name when no book has it", async ({ graph, missing, shown }) => {
    serveSummary(exploreIn(wish, graph), exploreIn(sword, NEITHER));
    showCard();

    expect(await screen.findByRole("link", { name: shown })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: missing })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: missing })).not.toBeInTheDocument();
  });

  it("disappears when no book has a map or a tree", async () => {
    serveSummary(exploreIn(wish, NEITHER), exploreIn(sword, NEITHER));
    showCard();

    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: explore.title })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows no card for a character without books, not even while loading", () => {
    serveSummary();
    showCard({ appearances: [] });

    expect(screen.queryByRole("heading", { name: explore.title })).not.toBeInTheDocument();
  });
});

describe("CharacterExploreCard book choice", () => {
  it("asks for the book in a dialog named after the chosen action", async () => {
    showCard();

    await userEvent.click(await screen.findByRole("button", { name: TREE }));

    expect(
      await screen.findByRole("dialog", { name: explore.picker.title.tree }),
    ).toBeInTheDocument();
  });

  it("offers only the books suitable for the chosen action", async () => {
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, ONLY_TREE), exploreIn(blood, BOTH));
    showCard({ appearances: [wish, sword, blood] });

    await userEvent.click(await screen.findByRole("button", { name: PERSON }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });
    expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
    expect(within(dialog).getByRole("radio", { name: "Останнє бажання" })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: /^Кров ельфів/u })).toBeInTheDocument();
  });

  it("names the series and the part of a book in the choice", async () => {
    serveSummary(exploreIn(wish, BOTH), exploreIn(blood, BOTH));
    showCard({ appearances: [wish, blood] });

    await userEvent.click(await screen.findByRole("button", { name: PERSON }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });
    expect(
      within(dialog).getByRole("radio", { name: /Кров ельфів\s*Відьмак, частина 3/u }),
    ).toBeInTheDocument();
  });

  it("moves focus to the first book without choosing it", async () => {
    showCard();

    await userEvent.click(await screen.findByRole("button", { name: PERSON }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });
    const firstBook = within(dialog).getByRole("radio", { name: "Останнє бажання" });
    await waitFor(() => expect(firstBook).toHaveFocus());
    expect(firstBook).not.toBeChecked();
  });

  it("keeps opening disabled until a book is chosen", async () => {
    showCard();

    await userEvent.click(await screen.findByRole("button", { name: PERSON }));

    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });
    expect(within(dialog).getByRole("button", { name: explore.picker.submit })).toBeDisabled();
  });

  it("opens the action for the chosen book", async () => {
    showCard();
    await userEvent.click(await screen.findByRole("button", { name: PERSON }));
    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.person });

    await userEvent.click(within(dialog).getByRole("radio", { name: "Меч призначення" }));
    await userEvent.click(within(dialog).getByRole("button", { name: explore.picker.submit }));

    expect(push).toHaveBeenCalledExactlyOnceWith(
      "/books/book-2/characters/graph?characterId=char-1",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("returns focus to the action after the dialog is cancelled", async () => {
    showCard();
    const action = await screen.findByRole("button", { name: TREE });
    await userEvent.click(action);
    const dialog = await screen.findByRole("dialog", { name: explore.picker.title.tree });

    await userEvent.click(within(dialog).getByRole("button", { name: explore.picker.cancel }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(action).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("CharacterExploreCard in one book", () => {
  it("links straight to the chosen book although others are suitable too", async () => {
    showCard({ scope: bookScopeOf(sword) });

    expect(await screen.findByRole("link", { name: PERSON })).toHaveAttribute(
      "href",
      "/books/book-2/characters/graph?characterId=char-1",
    );
    expect(screen.getByRole("link", { name: TREE })).toHaveAttribute(
      "href",
      "/books/book-2/characters/graph?characterId=char-1&view=tree",
    );
  });

  it("names the chosen book", async () => {
    showCard({ scope: bookScopeOf(sword) });

    expect(await screen.findByText("Меч призначення")).toBeInTheDocument();
  });

  it("leaves out an action the chosen book lacks although another book has it", async () => {
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, ONLY_PERSON));
    showCard({ scope: bookScopeOf(sword) });

    expect(await screen.findByRole("link", { name: PERSON })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: TREE })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: TREE })).not.toBeInTheDocument();
  });

  it("disappears when the chosen book has neither although another book has both", async () => {
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, NEITHER));
    showCard({ scope: bookScopeOf(sword) });

    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: explore.title })).not.toBeInTheDocument(),
    );
  });
});

describe("CharacterExploreCard summary states", () => {
  it("shows a busy card without actions while the summary loads", () => {
    respondToSummary = () => new Promise<Response>(() => {});
    showCard();

    expect(screen.getByRole("heading", { name: explore.title })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button", { name: PERSON })).not.toBeInTheDocument();
  });

  it("offers a retry after a failure and shows the actions once it succeeds", async () => {
    respondToSummary = failedResponse;
    showCard();

    expect(await screen.findByRole("alert")).toHaveTextContent(explore.error);
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, NEITHER));
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(await screen.findByRole("link", { name: PERSON })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps keyboard focus in the card from the retry to the loaded actions", async () => {
    respondToSummary = failedResponse;
    showCard();
    const retry = await screen.findByRole("button", { name: messages.common.retry });
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, NEITHER));

    act(() => retry.focus());
    await userEvent.keyboard("{Enter}");
    const person = await screen.findByRole("link", { name: PERSON });

    expect(document.body).not.toHaveFocus();
    await userEvent.tab();
    expect(person).toHaveFocus();
  });

  it("keeps the actions when refreshing the summary fails", async () => {
    serveSummary(exploreIn(wish, BOTH), exploreIn(sword, NEITHER));
    const { queryClient } = showCard();
    await screen.findByRole("link", { name: PERSON });

    respondToSummary = failedResponse;
    await act(() => queryClient.refetchQueries());
    await waitFor(() =>
      expect(queryClient.getQueryState(characterKeys.exploreSummary("char-1"))?.status).toBe(
        "error",
      ),
    );

    expect(screen.getByRole("link", { name: PERSON })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
