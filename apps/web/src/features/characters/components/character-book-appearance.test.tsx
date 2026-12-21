import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterBookExploreSummaryView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { BOOK_CHARACTER_UNSPECIFIED } from "@app/shared";
import { act, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CharacterScopedTab } from "../model/character-routes";

import { characterKeys } from "../api/character-keys";
import { useCharacterExploreSummary } from "../api/use-character-explore-summary";
import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
  makeCharacterDetails,
  makeRelationshipCategoryCounts,
} from "../model/characters.fixtures";
import { CharacterBookAppearance } from "./character-book-appearance";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const books = messages.characters.page.hub.books;
const explore = messages.characters.page.hub.explore;
const page = messages.characters.page;

const FACTS = "Факти в цій книзі: 3";
const NOTES = "Нотатки в цій книзі: 5";
const RELATIONSHIPS = "Зв’язки в цій книзі: 7";

const appearance = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" }),
  bookId: "book-2",
  id: "appearance-book-2",
});

const CONTENT_OF_EVERY_KIND: Partial<CharacterBookExploreSummaryView> = {
  factsCount: 3,
  notesCount: 5,
  relationships: {
    categoryCounts: makeRelationshipCategoryCounts({ family: 7 }),
    relatedCharacterCount: 4,
    relationshipCount: 7,
  },
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

type BookContent = { bookId: string; tab: CharacterScopedTab };

let contextRequests: string[];
let respondToDetails: () => Promise<Response>;
let respondToSummary: () => Promise<Response>;

function AppearanceHarness({
  onBack,
  onOpenBookContent,
  shown,
}: {
  onBack: Nullable<() => void>;
  onOpenBookContent: (content: BookContent) => void;
  shown: BookCharacterView;
}) {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);
  const exploreSummary = useCharacterExploreSummary({ characterId: "char-1" });

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Вкладки персонажа
      </button>
      <CharacterBookAppearance
        appearance={shown}
        bookSwitcher={null}
        characterId="char-1"
        characterName="Цирі"
        exploreSummary={exploreSummary}
        fallbackFocusRef={fallbackFocusRef}
        onBack={onBack}
        onOpenBookContent={onOpenBookContent}
        onUnlinked={vi.fn()}
      />
    </>
  );
}

function detailsResponse(status = 200, shown: BookCharacterView = appearance): Response {
  return new Response(
    JSON.stringify(
      status === 200 ? makeCharacterDetails({ appearances: [shown] }) : { message: "boom" },
    ),
    { headers: { "Content-Type": "application/json" }, status },
  );
}

function serveBookSummary(overrides: Partial<CharacterBookExploreSummaryView>) {
  respondToSummary = () =>
    Promise.resolve(
      summaryResponse([
        makeCharacterBookExploreSummary({ bookId: "book-1", factsCount: 11, notesCount: 12 }),
        makeCharacterBookExploreSummary({ bookId: "book-2", ...overrides }),
      ]),
    );
}

function showAppearance({
  shown = appearance,
  withBack = true,
}: { shown?: BookCharacterView; withBack?: boolean } = {}) {
  const onBack = vi.fn();
  const onOpenBookContent = vi.fn<(content: BookContent) => void>();
  const { queryClient } = renderWithProviders(
    <AppearanceHarness
      onBack={withBack ? onBack : null}
      onOpenBookContent={onOpenBookContent}
      shown={shown}
    />,
  );
  return { onBack, onOpenBookContent, queryClient };
}

function showAppearanceWith(overrides: Partial<BookCharacterView>) {
  const shown = { ...appearance, ...overrides };
  respondToDetails = () => Promise.resolve(detailsResponse(200, shown));
  showAppearance({ shown });
}

function summaryResponse(summaries: CharacterBookExploreSummaryView[], status = 200): Response {
  return new Response(
    JSON.stringify(
      status === 200 ? { books: summaries, characterId: "char-1" } : { message: "boom" },
    ),
    { headers: { "Content-Type": "application/json" }, status },
  );
}

beforeEach(() => {
  contextRequests = [];
  respondToDetails = () => Promise.resolve(detailsResponse());
  serveBookSummary(CONTENT_OF_EVERY_KIND);

  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    if (method === "GET" && url.pathname === "/api/characters/char-1") {
      contextRequests.push(url.searchParams.get("contextBookId") ?? "");
      return respondToDetails();
    }
    if (method === "GET" && url.pathname === "/api/characters/char-1/explore-summary") {
      return respondToSummary();
    }
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterBookAppearance details", () => {
  it("names the book it shows", () => {
    showAppearance();

    expect(screen.getByRole("heading", { level: 2, name: "Меч призначення" })).toBeInTheDocument();
  });

  it("introduces the character in this book with the series of the book", () => {
    showAppearanceWith({
      book: makeCharacterAppearanceBook({
        id: "book-2",
        series: { id: "series-1", name: "Відьмак", partNumber: 2 },
        title: "Меч призначення",
      }),
    });

    expect(screen.getByText(books.characterInBook)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Меч призначення" })).toBeInTheDocument();
    expect(
      screen.getByText(page.seriesPart.replace("{name}", "Відьмак").replace("{part}", "2")),
    ).toBeInTheDocument();
  });

  it("asks for the character in the context of its own book", async () => {
    showAppearance();

    await screen.findByRole("heading", { name: books.profile.title });

    expect(contextRequests).toEqual(["book-2"]);
  });

  it("shows a busy state while the book details load", () => {
    respondToDetails = () => new Promise<Response>(() => {});
    showAppearance();

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("heading", { name: books.profile.title })).not.toBeInTheDocument();
  });

  it("keeps the book title and actions while its details load", () => {
    respondToDetails = () => new Promise<Response>(() => {});
    showAppearance();

    expect(screen.getByRole("heading", { level: 2, name: "Меч призначення" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: books.actions.menu })).toBeInTheDocument();
  });

  it("retries book details that failed to load", async () => {
    let failing = true;
    respondToDetails = () => Promise.resolve(detailsResponse(failing ? 500 : 200));
    showAppearance();

    await screen.findByRole("button", { name: "Спробувати ще раз" });
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Спробувати ще раз" }));

    expect(await screen.findByRole("heading", { name: books.profile.title })).toBeInTheDocument();
  });

  it("keeps the book profile and shows the refresh banner when refreshing it fails", async () => {
    const { queryClient } = showAppearance();
    await screen.findByRole("heading", { name: books.profile.title });

    respondToDetails = () => Promise.resolve(detailsResponse(500));
    await act(() =>
      queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope("char-1") }),
    );

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: books.profile.title })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Спробувати ще раз" })).not.toBeInTheDocument();
  });

  it("replaces the book profile with the recovery when refreshing it answers 404", async () => {
    const { queryClient } = showAppearance();
    await screen.findByRole("heading", { name: books.profile.title });

    respondToDetails = () => Promise.resolve(detailsResponse(404));
    await act(() =>
      queryClient.invalidateQueries({ queryKey: characterKeys.detailsScope("char-1") }),
    );

    expect(await screen.findByRole("heading", { name: page.unavailableTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: books.profile.title })).not.toBeInTheDocument();
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
  });
});

describe("CharacterBookAppearance book content", () => {
  it("counts the facts, relationships and notes of this book", async () => {
    showAppearance();

    const buttons = await screen.findAllByRole("button", { name: / в цій книзі: \d+$/u });
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      FACTS,
      RELATIONSHIPS,
      NOTES,
    ]);
    expect(screen.getByRole("heading", { name: books.explore.title })).toBeInTheDocument();
  });

  it("puts the records of this book right after the header and before the profile", async () => {
    showAppearance();

    await screen.findByRole("button", { name: FACTS });
    const headings = screen.getAllByRole("heading").map((heading) => heading.textContent);

    expect(headings.slice(0, 3)).toEqual([
      "Меч призначення",
      books.explore.title,
      books.profile.title,
    ]);
  });

  it.each<{ missing: string; overrides: Partial<CharacterBookExploreSummaryView>; shown: string }>([
    { missing: "Факти", overrides: { factsCount: 0 }, shown: NOTES },
    { missing: "Нотатки", overrides: { notesCount: 0 }, shown: FACTS },
    {
      missing: "Зв’язки",
      overrides: { relationships: makeCharacterBookExploreSummary().relationships },
      shown: FACTS,
    },
  ])("leaves out $missing the book has none of", async ({ missing, overrides, shown }) => {
    serveBookSummary({ ...CONTENT_OF_EVERY_KIND, ...overrides });
    showAppearance();

    expect(await screen.findByRole("button", { name: shown })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${missing} в цій книзі`, "u") }),
    ).not.toBeInTheDocument();
  });

  it("shows no content block for a book without any content", async () => {
    serveBookSummary({});
    showAppearance();

    await screen.findByRole("heading", { name: books.profile.title });
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: books.explore.title })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the profile and offers a retry when the content counts fail", async () => {
    respondToSummary = () => Promise.resolve(summaryResponse([], 500));
    showAppearance();

    expect(await screen.findByText(explore.error)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: books.profile.title })).toBeInTheDocument();
    serveBookSummary(CONTENT_OF_EVERY_KIND);
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(await screen.findByRole("button", { name: FACTS })).toBeInTheDocument();
    expect(screen.queryByText(explore.error)).not.toBeInTheDocument();
  });

  it("keeps keyboard focus in the content block from the retry to the loaded counts", async () => {
    respondToSummary = () => Promise.resolve(summaryResponse([], 500));
    showAppearance();
    const retry = await screen.findByRole("button", { name: messages.common.retry });
    serveBookSummary(CONTENT_OF_EVERY_KIND);

    act(() => retry.focus());
    await userEvent.keyboard("{Enter}");
    const facts = await screen.findByRole("button", { name: FACTS });

    expect(document.body).not.toHaveFocus();
    await userEvent.tab();
    expect(facts).toHaveFocus();
  });

  it("hands the focus to the panel when the retried block turns out to be empty", async () => {
    respondToSummary = () => Promise.resolve(summaryResponse([], 500));
    showAppearance();
    const retry = await screen.findByRole("button", { name: messages.common.retry });
    serveBookSummary({});

    act(() => retry.focus());
    await userEvent.keyboard("{Enter}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Вкладки персонажа" })).toHaveFocus(),
    );
    expect(screen.queryByRole("heading", { name: books.explore.title })).not.toBeInTheDocument();
  });

  it("keeps the content counts when refreshing them fails", async () => {
    const { queryClient } = showAppearance();
    await screen.findByRole("button", { name: FACTS });

    respondToSummary = () => Promise.resolve(summaryResponse([], 500));
    await act(() => queryClient.refetchQueries({ queryKey: characterKeys.exploreSummaryScope() }));
    await waitFor(() =>
      expect(queryClient.getQueryState(characterKeys.exploreSummary("char-1"))?.status).toBe(
        "error",
      ),
    );

    expect(screen.getByRole("button", { name: FACTS })).toBeInTheDocument();
    expect(screen.queryByText(explore.error)).not.toBeInTheDocument();
  });
});

describe("CharacterBookAppearance profile", () => {
  const nameField = messages.characters.spoilers.displayName;

  it("shows the book name next to the general name when they differ", async () => {
    showAppearanceWith({ displayName: "Біловолосий" });

    const name = await screen.findByRole("group", { name: nameField });
    expect(within(name).getByText("Біловолосий")).toBeInTheDocument();
    expect(
      within(name).getByText(books.profile.generalName.replace("{name}", "Ґеральт")),
    ).toBeInTheDocument();
  });

  it("shows no name row for a book name equal to the general one", async () => {
    showAppearanceWith({ displayName: "Ґеральт" });

    await screen.findByRole("heading", { name: books.profile.title });

    expect(screen.queryByRole("group", { name: nameField })).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(page.sourceGlobal, "iu"))).not.toBeInTheDocument();
  });

  it("keeps a spoiler-hidden book name behind a reveal control, not the empty state", async () => {
    showAppearanceWith({
      displayName: null,
      hiddenFields: ["displayName"],
      importance: BOOK_CHARACTER_UNSPECIFIED.importance,
    });

    const revealName = messages.characters.spoiler.show.displayName;

    expect(await screen.findByRole("button", { name: revealName })).toBeInTheDocument();
    expect(screen.queryByText(books.profile.emptyTitle)).not.toBeInTheDocument();
  });

  it("keeps a spoiler-hidden book description behind a reveal control without a description label", async () => {
    showAppearanceWith({ description: null, hiddenFields: ["description"] });

    expect(
      await screen.findByRole("button", {
        name: messages.characters.spoiler.show.description,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(page.bookDescription)).not.toBeInTheDocument();
  });

  it("V3p W94 keeps a hidden portrait out of the page and offers Show portrait", async () => {
    showAppearanceWith({ hiddenFields: ["portrait"], portrait: null, portraitIsSpoiler: true });

    expect(
      await screen.findByRole("button", { name: messages.characters.spoiler.show.portrait }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Ґеральт/ })).not.toBeInTheDocument();
  });

  it("V3 labels a hidden narrator flag by its neutral name, never as unreliable", async () => {
    showAppearanceWith({ hiddenFields: ["unreliableNarrator"], isPovCharacter: true });

    expect(
      await screen.findByText(messages.characters.spoiler.narratorReliability),
    ).toBeInTheDocument();
    expect(screen.queryByText(messages.characters.page.unreliableNarrator)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.characters.spoiler.show.unreliableNarrator }),
    ).toBeInTheDocument();
  });

  it("shows the compact empty state when the book has no own profile fields", async () => {
    showAppearanceWith({ importance: BOOK_CHARACTER_UNSPECIFIED.importance });

    expect(await screen.findByText(books.profile.emptyTitle)).toBeInTheDocument();
  });

  it("shows the importance and no rows for optional fields the book leaves unset", async () => {
    showAppearanceWith({ importance: "major" });

    const importance = await screen.findByRole("group", {
      name: messages.characters.edit.importance,
    });
    expect(within(importance).getByText(messages.characters.importance.major)).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: books.profile.perspective }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: page.narrator })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: page.status })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: page.firstAppearance })).not.toBeInTheDocument();
  });

  it("describes the character in this book without a visible description label", async () => {
    showAppearanceWith({ description: "Тут він уже сивий." });

    expect(await screen.findByRole("heading", { name: books.about })).toBeInTheDocument();
    expect(screen.getByText("Тут він уже сивий.")).toBeInTheDocument();
    expect(screen.queryByText(page.bookDescription)).not.toBeInTheDocument();
  });
});

describe("CharacterBookAppearance navigation", () => {
  it("goes back to the list from its back control", async () => {
    const { onBack } = showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.back }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("offers no way back when it is the only book", () => {
    showAppearance({ withBack: false });

    expect(screen.queryByRole("button", { name: books.back })).not.toBeInTheDocument();
  });

  it.each<{ label: string; tab: CharacterScopedTab }>([
    { label: FACTS, tab: "facts" },
    { label: RELATIONSHIPS, tab: "relationships" },
    { label: NOTES, tab: "notes" },
  ])("opens the $tab of this book", async ({ label, tab }) => {
    const { onOpenBookContent } = showAppearance();

    await userEvent.click(await screen.findByRole("button", { name: label }));

    expect(onOpenBookContent).toHaveBeenCalledExactlyOnceWith({ bookId: "book-2", tab });
  });

  it("offers no map or tree even when the book has both", async () => {
    serveBookSummary({
      ...CONTENT_OF_EVERY_KIND,
      graph: { canExploreFamilyTree: true, canExplorePerson: true },
    });
    showAppearance();

    await screen.findByRole("button", { name: RELATIONSHIPS });
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href.includes("/characters/graph"))).toEqual([]);
  });

  it("links the book page from its cover and from its title", () => {
    showAppearance();
    const openBook = page.openBook.replace("{title}", "Меч призначення");
    const heading = screen.getByRole("heading", { level: 2, name: "Меч призначення" });

    expect(screen.getByRole("link", { name: openBook })).toHaveAttribute("href", "/books/book-2");
    expect(within(heading).getByRole("link", { name: "Меч призначення" })).toHaveAttribute(
      "href",
      "/books/book-2",
    );
  });

  it("keeps no separate book page or profile edit link outside the actions menu", async () => {
    showAppearance();

    await screen.findByRole("heading", { name: books.profile.title });

    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href === "/books/book-2")).toHaveLength(2);
    expect(hrefs.filter((href) => href.includes("/edit"))).toEqual([]);
    expect(screen.queryByRole("link", { name: "До книги" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: books.actions.edit })).not.toBeInTheDocument();
  });
});

describe("CharacterBookActionsMenu", () => {
  it("edits the character profile in this book from the actions menu", async () => {
    showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.actions.menu }));

    expect(await screen.findByRole("menuitem", { name: books.actions.edit })).toHaveAttribute(
      "href",
      "/characters/char-1/edit?bookId=book-2",
    );
  });

  it("offers editing first and unlinking second in the actions menu", async () => {
    showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.actions.menu }));

    const items = await screen.findAllByRole("menuitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAccessibleName(books.actions.edit);
    expect(items[1]).toHaveAccessibleName(books.actions.unlink);
  });

  it("asks to confirm before unlinking the book", async () => {
    showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.actions.menu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: books.actions.unlink }));

    expect(
      await screen.findByRole("button", { name: messages.characters.unlink.confirmAction }),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(0);
  });

  it("returns the focus to the actions menu when unlinking is cancelled", async () => {
    showAppearance();
    const menu = screen.getByRole("button", { name: books.actions.menu });

    await userEvent.click(menu);
    await userEvent.click(await screen.findByRole("menuitem", { name: books.actions.unlink }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(menu).toHaveFocus());
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(0);
  });
});
