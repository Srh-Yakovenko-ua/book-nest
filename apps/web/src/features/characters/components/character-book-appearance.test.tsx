import "@testing-library/jest-dom/vitest";
import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterDetails,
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

const appearance = makeBookCharacterView({
  book: makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" }),
  bookId: "book-2",
  id: "appearance-book-2",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let contextRequests: string[];
let respondToDetails: () => Promise<Response>;

function AppearanceHarness({
  onBack,
  onOpenTarget,
}: {
  onBack: Nullable<() => void>;
  onOpenTarget: (target: unknown) => void;
}) {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Вкладки персонажа
      </button>
      <CharacterBookAppearance
        appearance={appearance}
        characterId="char-1"
        fallbackFocusRef={fallbackFocusRef}
        onBack={onBack}
        onOpenTarget={onOpenTarget}
        onUnlinked={vi.fn()}
        renderNoteAction={() => null}
      />
    </>
  );
}

function detailsResponse(status = 200): Response {
  return new Response(
    JSON.stringify(
      status === 200 ? makeCharacterDetails({ appearances: [appearance] }) : { message: "boom" },
    ),
    { headers: { "Content-Type": "application/json" }, status },
  );
}

function showAppearance({ withBack = true }: { withBack?: boolean } = {}) {
  const onBack = vi.fn();
  const onOpenTarget = vi.fn<(target: unknown) => void>();
  renderWithProviders(
    <AppearanceHarness onBack={withBack ? onBack : null} onOpenTarget={onOpenTarget} />,
  );
  return { onBack, onOpenTarget };
}

beforeEach(() => {
  contextRequests = [];
  respondToDetails = () => Promise.resolve(detailsResponse());

  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    if (method === "GET" && url.pathname === "/api/characters/char-1") {
      contextRequests.push(url.searchParams.get("contextBookId") ?? "");
      return respondToDetails();
    }
    if (method === "GET" && url.pathname === "/api/books/book-2/characters/char-1/facts") {
      return Promise.resolve(
        new Response(
          JSON.stringify({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 }),
          { headers: { "Content-Type": "application/json" } },
        ),
      );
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

  it("asks for the character in the context of its own book", async () => {
    showAppearance();

    await screen.findByRole("button", { name: books.explore.facts });

    expect(contextRequests).toEqual(["book-2"]);
  });

  it("shows a busy state while the book details load", () => {
    respondToDetails = () => new Promise<Response>(() => {});
    showAppearance();

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button", { name: books.explore.facts })).not.toBeInTheDocument();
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

    expect(await screen.findByRole("button", { name: books.explore.facts })).toBeInTheDocument();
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

  it.each([
    { label: books.explore.facts, target: { factBookId: "book-2", tab: "facts" } },
    {
      label: books.explore.relationships,
      target: { relContext: "book-2", tab: "relationships" },
    },
    { label: books.explore.notes, target: { noteBook: "book-2", tab: "notes" } },
  ])("opens $label for this book", async ({ label, target }) => {
    const { onOpenTarget } = showAppearance();

    await userEvent.click(await screen.findByRole("button", { name: label }));

    expect(onOpenTarget).toHaveBeenCalledExactlyOnceWith(target);
  });

  it.each([books.explore.graph, books.explore.tree])("links %s to this book", async (label) => {
    showAppearance();

    expect(await screen.findByRole("link", { name: label })).toHaveAttribute(
      "href",
      expect.stringContaining("book-2"),
    );
  });

  it("links the book page", () => {
    showAppearance();

    expect(screen.getByRole("link", { name: books.bookPage })).toHaveAttribute(
      "href",
      "/books/book-2",
    );
  });
});

describe("CharacterBookActionsMenu", () => {
  it("edits the character in this book", async () => {
    showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.actions.menu }));

    expect(await screen.findByRole("menuitem", { name: books.actions.edit })).toHaveAttribute(
      "href",
      "/characters/char-1/edit?bookId=book-2",
    );
  });

  it("asks to confirm before unlinking the book", async () => {
    showAppearance();

    await userEvent.click(screen.getByRole("button", { name: books.actions.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.characters.card.unlink }),
    );

    expect(await screen.findByRole("button", { name: "Прибрати" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(0);
  });
});
