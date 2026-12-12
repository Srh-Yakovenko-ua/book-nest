import "@testing-library/jest-dom/vitest";
import type { BookCharacterView } from "@app/shared";
import type { ReactNode } from "react";

import { useRef } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterDetails,
} from "../model/characters.fixtures";
import { CharacterImpressionAddButton } from "./character-impression-add-button";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const impressions = messages.characters.page.hub.impressions;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let contextRequests: string[];
let detailsStatus: number;
let servedAppearances: BookCharacterView[];

function AddButtonHarness({ onOpenBook }: { onOpenBook: (bookId: string) => void }) {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Огляд персонажа
      </button>
      <CharacterImpressionAddButton
        appearances={servedAppearances}
        characterId="char-1"
        fallbackFocusRef={fallbackFocusRef}
        onOpenBook={onOpenBook}
      />
    </>
  );
}

function appearanceIn(
  id: string,
  title: string,
  overrides: Partial<BookCharacterView> = {},
): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id, title }),
    bookId: id,
    id: `appearance-${id}`,
    ...overrides,
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function showButton() {
  const onOpenBook = vi.fn<(bookId: string) => void>();
  renderWithProviders(<AddButtonHarness onOpenBook={onOpenBook} />);
  return { onOpenBook };
}

beforeEach(() => {
  contextRequests = [];
  detailsStatus = 200;
  servedAppearances = [appearanceIn("book-1", "Останнє бажання")];

  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if ((init?.method ?? "GET") === "GET" && url.pathname === "/api/characters/char-1") {
      contextRequests.push(url.searchParams.get("contextBookId") ?? "");
      return Promise.resolve(
        detailsStatus === 200
          ? jsonResponse(makeCharacterDetails({ appearances: servedAppearances }))
          : jsonResponse({ message: "boom" }, detailsStatus),
      );
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterImpressionAddButton with one book", () => {
  it("offers nothing to a character in no book", () => {
    servedAppearances = [];
    showButton();

    expect(screen.queryByRole("button", { name: impressions.add })).not.toBeInTheDocument();
  });

  it("opens an empty impression form for the only book", async () => {
    showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    const dialog = await screen.findByRole("dialog", { name: impressions.form.createTitle });
    expect(within(dialog).getByRole("textbox", { name: impressions.form.label })).toHaveValue("");
    expect(contextRequests).toContain("book-1");
  });

  it("opens the existing impression for editing instead of a blank one", async () => {
    servedAppearances = [
      appearanceIn("book-1", "Останнє бажання", { personalImpression: "Сподобався." }),
    ];
    showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    const dialog = await screen.findByRole("dialog", { name: impressions.form.editTitle });
    expect(within(dialog).getByRole("textbox", { name: impressions.form.label })).toHaveValue(
      "Сподобався.",
    );
  });

  it("sends a hidden impression to its book instead of a form", async () => {
    servedAppearances = [
      appearanceIn("book-1", "Останнє бажання", {
        hiddenFields: ["personalImpression"],
        personalImpression: null,
      }),
    ];
    const { onOpenBook } = showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    await waitFor(() => expect(onOpenBook).toHaveBeenCalledExactlyOnceWith("book-1"));
    expect(toast.info).toHaveBeenCalledWith(impressions.overview.revealFirst);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends a spoiler impression to its book instead of a form", async () => {
    servedAppearances = [
      appearanceIn("book-1", "Останнє бажання", {
        personalImpression: "Таємниця.",
        personalImpressionIsSpoiler: true,
      }),
    ];
    const { onOpenBook } = showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    await waitFor(() => expect(onOpenBook).toHaveBeenCalledExactlyOnceWith("book-1"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says the impression could not be opened when the book fails to load", async () => {
    detailsStatus = 500;
    showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(impressions.overview.openError));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("CharacterImpressionAddButton with several books", () => {
  beforeEach(() => {
    servedAppearances = [
      appearanceIn("book-1", "Останнє бажання"),
      appearanceIn("book-2", "Меч призначення"),
    ];
  });

  it("asks for the book first without loading any", async () => {
    showButton();

    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Останнє бажання",
      "Меч призначення",
    ]);
    expect(screen.getByText(impressions.overview.chooseBook)).toBeInTheDocument();
    expect(contextRequests).toEqual([]);
  });

  it("opens the impression form of the chosen book", async () => {
    showButton();
    await userEvent.click(screen.getByRole("button", { name: impressions.add }));

    await userEvent.click(await screen.findByRole("menuitem", { name: "Меч призначення" }));

    expect(
      await screen.findByRole("dialog", { name: impressions.form.createTitle }),
    ).toBeInTheDocument();
    expect([...new Set(contextRequests)]).toEqual(["book-2"]);
  });
});
