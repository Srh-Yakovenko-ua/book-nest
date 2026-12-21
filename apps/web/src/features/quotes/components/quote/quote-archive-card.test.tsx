import "@testing-library/jest-dom/vitest";

import type { QuoteView } from "@app/shared";
import type { ComponentProps } from "react";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeQuote, stubTextMetrics } from "../../model/quotes.fixtures";
import { QuoteArchiveCard } from "./quote-archive-card";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const QUOTE_TEXT = "Страх — убивця розуму.";

const spoilerCopy = messages.common.spoiler;

const LONG_COMMENT =
  "Перечитую цей абзац щоразу, коли треба зібратися: він коротко описує саме те, що зі мною відбувається перед складною розмовою.";

const fetchMock = vi.fn();
const writeText = vi.fn();

let restoreMetrics: () => void = () => undefined;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Дії для цитати" }));
}

function quoteCall(method: string) {
  return fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes("/api/books/book-1/quotes/quote-1") &&
      String(init?.method ?? "GET").toUpperCase() === method,
  ) as [string, RequestInit] | undefined;
}

function renderCard(overrides: Partial<QuoteView> = {}) {
  return renderWithProviders(<QuoteArchiveCard quote={makeQuote(overrides)} />);
}

function renderEmbeddedCard(overrides: Partial<QuoteView> = {}) {
  return renderWithProviders(<QuoteArchiveCard layout="embedded" quote={makeQuote(overrides)} />);
}

function updateBody(): unknown {
  const call = quoteCall("PATCH");
  if (call === undefined) throw new Error("no PATCH call was made");
  return JSON.parse(String(call[1].body));
}

beforeEach(() => {
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/books/book-1/quotes/quote-1") && method === "PATCH") {
      const body = JSON.parse(String(init?.body)) as Partial<QuoteView>;
      return Promise.resolve(jsonResponse(makeQuote(body)));
    }
    if (url.includes("/api/books/book-1/quotes/quote-1") && method === "DELETE") {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            deletedAt: "2026-12-19T10:00:00.000Z",
            purgeAt: "2027-01-18T10:00:00.000Z",
            quoteId: "quote-1",
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
      );
    }
    if (url === "/api/books/book-1" && method === "GET") {
      return Promise.resolve(jsonResponse(makeBookDetailsView({ id: "book-1", pagesCount: 300 })));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  restoreMetrics();
  restoreMetrics = () => undefined;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("QuoteArchiveCard content", () => {
  it("shows the book title, the author and the quote text", () => {
    renderCard();

    expect(screen.getByRole("link", { name: "Дюна" })).toBeInTheDocument();
    expect(screen.getByText("Френк Герберт")).toBeInTheDocument();
    expect(screen.getByText(QUOTE_TEXT)).toBeInTheDocument();
  });

  it("joins the chapter and the page into one meta line", () => {
    renderCard({ chapter: "Розділ III", page: 87 });

    expect(screen.getByText("Розділ III · стор. 87")).toBeInTheDocument();
  });

  it("leaves the page out of the meta line when the quote has no page", () => {
    renderCard({ chapter: "Розділ III", page: null });

    expect(screen.getByText("Розділ III")).toBeInTheDocument();
    expect(screen.queryByText(/стор\./)).not.toBeInTheDocument();
  });

  it("falls back to the unknown-author label when the book has no author", () => {
    renderCard({ book: { ...makeQuote().book, firstAuthorName: "" } });

    expect(screen.getByText("Автор невідомий")).toBeInTheDocument();
  });

  it("links the cover and the title to the book page", () => {
    renderCard();

    expect(screen.getByRole("link", { name: "Дюна" })).toHaveAttribute("href", "/books/book-1");
    expect(screen.getByRole("link", { name: "Обкладинка книги «Дюна»" })).toHaveAttribute(
      "href",
      "/books/book-1",
    );
  });

  it("shows the comment under its own label", () => {
    renderCard({ comment: "Улюблена мантра проти страху." });

    expect(screen.getByText("Коментар")).toBeInTheDocument();
    expect(screen.getByText("Улюблена мантра проти страху.")).toBeInTheDocument();
  });

  it("renders no comment block for a quote without a comment", () => {
    renderCard({ comment: null });

    expect(screen.queryByText("Коментар")).not.toBeInTheDocument();
  });

  it("offers only the favorite and the actions menu on the card itself", () => {
    renderCard();

    expect(
      screen
        .getAllByRole("button")
        .map((button) => button.textContent || button.getAttribute("aria-label")),
    ).toEqual(["Додати цитату в улюблені", "Дії для цитати"]);
  });

  it("keeps the book link inside the actions menu instead of the card body", () => {
    renderCard();

    expect(screen.queryByText("Перейти до книги")).not.toBeInTheDocument();
    expect(screen.queryByText("До книги")).not.toBeInTheDocument();
  });
});

describe("QuoteArchiveCard spoilers", () => {
  it("hides the text of a spoiler quote behind the gate", () => {
    renderCard({ isSpoiler: true });

    expect(screen.queryByText(QUOTE_TEXT)).not.toBeInTheDocument();
    expect(screen.getByText(spoilerCopy.hidden)).toBeInTheDocument();
    expect(screen.getByText(spoilerCopy.wholeDescription)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.showQuote })).toBeInTheDocument();
  });

  it("leaves the spoiler badge out of the card, since the gate already says so", () => {
    renderCard({ isSpoiler: true });

    expect(screen.getByText(spoilerCopy.hidden)).toBeInTheDocument();
    expect(screen.queryByText("Спойлер")).not.toBeInTheDocument();
  });

  it("keeps the comment and the chapter out of the DOM while the quote is masked", () => {
    renderCard({
      chapter: "Розділ III",
      comment: "Найсильніша сцена книги.",
      isSpoiler: true,
      page: 87,
    });

    expect(screen.queryByText(QUOTE_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByText("Найсильніша сцена книги.")).not.toBeInTheDocument();
    expect(screen.queryByText("Коментар")).not.toBeInTheDocument();
    expect(screen.queryByText(/Розділ III/)).not.toBeInTheDocument();
    expect(screen.getByText("стор. 87")).toBeInTheDocument();
  });

  it("carries no spoiler wording at all for an ordinary quote", () => {
    renderCard({ isSpoiler: false });

    expect(screen.queryByText("Без спойлерів")).not.toBeInTheDocument();
    expect(screen.queryByText("Спойлер")).not.toBeInTheDocument();
  });
});

describe("QuoteArchiveCard full view", () => {
  function clampEverything() {
    restoreMetrics = stubTextMetrics({ clientHeight: 100, scrollHeight: 500 });
  }

  it("offers the full view when the text outgrows the clamp", () => {
    clampEverything();

    renderCard();

    expect(screen.getByRole("button", { name: "Показати повністю" })).toBeInTheDocument();
  });

  it("opens the dialog with the whole text", async () => {
    clampEverything();
    renderCard();

    await userEvent.click(screen.getByRole("button", { name: "Показати повністю" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(QUOTE_TEXT)).toBeInTheDocument();
  });

  it("reveals the whole spoiler text and its comment in the dialog without gating it again", async () => {
    renderCard({ comment: "Найсильніша сцена книги.", isSpoiler: true });

    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showQuote }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(QUOTE_TEXT)).toBeInTheDocument();
    expect(within(dialog).getByText("Найсильніша сцена книги.")).toBeInTheDocument();
    expect(within(dialog).queryByText(spoilerCopy.hidden)).not.toBeInTheDocument();
  });

  it("masks the quote again once the full view closes, with focus back on Show quote", async () => {
    renderCard({ comment: "Найсильніша сцена книги.", isSpoiler: true });

    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showQuote }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.getByRole("button", { name: spoilerCopy.showQuote })).toHaveFocus();
    expect(screen.queryByText(QUOTE_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByText("Найсильніша сцена книги.")).not.toBeInTheDocument();
  });

  it("leaves the comment without a trigger while it fits the clamp", () => {
    renderCard({ comment: LONG_COMMENT });

    expect(
      screen.queryByRole("button", { name: "Показати коментар повністю" }),
    ).not.toBeInTheDocument();
  });

  it("offers no comment trigger on a masked quote even when the comment outgrows the clamp", () => {
    clampEverything();

    renderCard({ comment: LONG_COMMENT, isSpoiler: true });

    expect(
      screen.queryByRole("button", { name: "Показати коментар повністю" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.showQuote })).toBeInTheDocument();
  });

  it("opens the dialog with the whole comment", async () => {
    clampEverything();
    renderCard({ comment: LONG_COMMENT });

    await userEvent.click(screen.getByRole("button", { name: "Показати коментар повністю" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(LONG_COMMENT)).toBeInTheDocument();
  });
});

describe("QuoteArchiveCard favorite", () => {
  it("labels the heart as an addition for a quote that is not favorite", () => {
    renderCard({ isFavorite: false });

    expect(screen.getByRole("button", { name: "Додати цитату в улюблені" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("labels the heart as a removal for a favorite quote", () => {
    renderCard({ isFavorite: true });

    expect(screen.getByRole("button", { name: "Прибрати цитату з улюблених" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("asks the API to mark the quote favorite", async () => {
    renderCard({ isFavorite: false });

    await userEvent.click(screen.getByRole("button", { name: "Додати цитату в улюблені" }));

    await waitFor(() => expect(quoteCall("PATCH")).toBeDefined());
    expect(updateBody()).toEqual({ isFavorite: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Цитату додано в улюблені"));
  });

  it("asks the API to drop a favorite quote from favorites", async () => {
    renderCard({ isFavorite: true });

    await userEvent.click(screen.getByRole("button", { name: "Прибрати цитату з улюблених" }));

    await waitFor(() => expect(quoteCall("PATCH")).toBeDefined());
    expect(updateBody()).toEqual({ isFavorite: false });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Цитату прибрано з улюблених"));
  });
});

describe("QuoteArchiveCard actions menu", () => {
  const quoteActions = messages.quotes.actions;
  const deleteDialog = messages.quotes.delete;

  async function openDeleteConfirmation() {
    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: quoteActions.delete }));
    return screen.findByRole("alertdialog");
  }

  function holdDelete() {
    let release: () => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              new Response(
                JSON.stringify({
                  deletedAt: "2026-12-19T10:00:00.000Z",
                  purgeAt: "2027-01-18T10:00:00.000Z",
                  quoteId: "quote-1",
                }),
                { headers: { "Content-Type": "application/json" } },
              ),
            );
        }),
    );
    return () => release();
  }

  it("offers editing, copying and deletion without a book entry", async () => {
    renderCard();

    await openMenu();

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Редагувати",
      "Копіювати цитату",
      "Видалити цитату",
    ]);
  });

  it("copies the quote text and confirms it with a toast", async () => {
    renderCard();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Копіювати цитату" }));

    expect(writeText).toHaveBeenCalledWith(QUOTE_TEXT);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Цитату скопійовано"));
  });

  it("confirms the copy only once the clipboard has accepted the text", async () => {
    let acceptCopy: () => void = () => undefined;
    writeText.mockReturnValue(
      new Promise<void>((resolve) => {
        acceptCopy = resolve;
      }),
    );
    renderCard();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: quoteActions.copy }));

    expect(writeText).toHaveBeenCalledWith(QUOTE_TEXT);
    expect(toast.success).not.toHaveBeenCalled();
    acceptCopy();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(messages.quotes.copy.success));
  });

  it("reports a blocked clipboard with a single error toast", async () => {
    writeText.mockRejectedValue(new Error("blocked"));
    renderCard();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Копіювати цитату" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Не вдалося скопіювати цитату"));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("offers editing and deletion but no copy for a masked quote", async () => {
    renderCard({ isSpoiler: true });

    await openMenu();

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      quoteActions.edit,
      quoteActions.delete,
    ]);
    expect(await screen.findByRole("menuitem", { name: quoteActions.edit })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it("still offers no copy after the full view of a masked quote has closed", async () => {
    renderCard({ isSpoiler: true });
    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showQuote }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await openMenu();

    expect(await screen.findByRole("menuitem", { name: quoteActions.edit })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: quoteActions.copy })).not.toBeInTheDocument();
  });

  it("asks before the editor of a masked quote mounts or reads anything", async () => {
    renderCard({ isSpoiler: true });

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: quoteActions.edit }));

    expect(
      await screen.findByRole("alertdialog", { name: spoilerCopy.editBoundary.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Редагувати цитату" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Сторінка")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns focus to the actions menu and opens no editor when the boundary is cancelled", async () => {
    renderCard({ isSpoiler: true });

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: quoteActions.edit }));
    const boundary = await screen.findByRole("alertdialog", {
      name: spoilerCopy.editBoundary.title,
    });
    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: quoteActions.menuLabel })).toHaveFocus(),
    );
    expect(screen.queryByRole("dialog", { name: "Редагувати цитату" })).not.toBeInTheDocument();
    expect(screen.queryByText(QUOTE_TEXT)).not.toBeInTheDocument();
  });

  it("opens the edit form once the boundary is confirmed", async () => {
    renderCard({ isSpoiler: true });

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: quoteActions.edit }));
    await userEvent.click(
      await screen.findByRole("button", { name: spoilerCopy.editBoundary.confirm }),
    );

    expect(await screen.findByRole("dialog", { name: "Редагувати цитату" })).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("opens the edit dialog", async () => {
    renderCard();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Редагувати" }));

    expect(await screen.findByRole("dialog", { name: "Редагувати цитату" })).toBeInTheDocument();
  });

  it("caps the edited page at the book's page count", async () => {
    renderCard({ page: 87 });

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Редагувати" }));
    const dialog = await screen.findByRole("dialog", { name: "Редагувати цитату" });
    const page = within(dialog).getByLabelText("Сторінка");
    await waitFor(() => expect(page).toHaveAttribute("max", "300"));

    await userEvent.clear(page);
    await userEvent.type(page, "301");
    await userEvent.click(within(dialog).getByRole("button", { name: "Зберегти зміни" }));

    expect(await within(dialog).findByText("У книзі лише 300 сторінок")).toBeInTheDocument();
    expect(quoteCall("PATCH")).toBeUndefined();
  });

  it("asks for confirmation before deleting", async () => {
    renderCard();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "Видалити цитату" }));

    expect(await screen.findByRole("alertdialog")).toHaveAccessibleName("Видалити цитату?");
    expect(quoteCall("DELETE")).toBeUndefined();
  });

  it("says the quote moves to the trash, where it can be restored", async () => {
    renderCard();

    const confirmation = await openDeleteConfirmation();

    expect(confirmation).toHaveAccessibleDescription(deleteDialog.description);
    expect(confirmation).not.toHaveTextContent(/неможливо скасувати/i);
  });

  it("deletes the quote once the confirmation is accepted", async () => {
    renderCard();

    const confirmation = await openDeleteConfirmation();
    await userEvent.click(
      await within(confirmation).findByRole("button", { name: deleteDialog.confirm }),
    );

    await waitFor(() => expect(quoteCall("DELETE")).toBeDefined());
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Цитату видалено",
        expect.objectContaining({ description: undefined }),
      ),
    );
  });

  it("keeps the confirmation open with an inline error when the server rejects the delete", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "nope" }), {
          headers: { "Content-Type": "application/json" },
          status: 404,
        }),
      ),
    );
    renderCard();
    const confirmation = await openDeleteConfirmation();

    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    expect(await within(confirmation).findByRole("alert")).toHaveTextContent(deleteDialog.error);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("closes and admits an unknown outcome when the delete fails on the server", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "boom" }), {
          headers: { "Content-Type": "application/json" },
          status: 500,
        }),
      ),
    );
    renderCard();
    const confirmation = await openDeleteConfirmation();

    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.warning).toHaveBeenCalledWith(
      messages.common.outcome.unknownTitle,
      expect.anything(),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the confirmation open on Escape while the deletion is pending", async () => {
    const release = holdDelete();
    renderCard();
    const confirmation = await openDeleteConfirmation();
    const confirm = within(confirmation).getByRole("button", { name: deleteDialog.confirm });

    await userEvent.click(confirm);
    await waitFor(() => expect(confirm).toHaveTextContent(messages.common.pending.deleting));
    await userEvent.keyboard("{Escape}");

    expect(confirmation).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith(deleteDialog.success, expect.anything());
  });

  it("sends a single DELETE when the confirmation is pressed twice", async () => {
    const release = holdDelete();
    renderCard();
    const confirmation = await openDeleteConfirmation();

    await userEvent
      .setup({ delay: null })
      .dblClick(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    release();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(deleteDialog.success, expect.anything()),
    );
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(1);
  });

  it("returns focus to the actions menu when the deletion is cancelled", async () => {
    renderCard();
    const confirmation = await openDeleteConfirmation();

    await userEvent.click(
      within(confirmation).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: quoteActions.menuLabel })).toHaveFocus(),
    );
    expect(quoteCall("DELETE")).toBeUndefined();
  });
});

describe("QuoteArchiveCard embedded in the book page", () => {
  it("shows the quote without the book link, the cover or the author", () => {
    renderEmbeddedCard();

    expect(screen.getByText(QUOTE_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText("Дюна")).not.toBeInTheDocument();
    expect(screen.queryByText("Френк Герберт")).not.toBeInTheDocument();
  });

  it("keeps the same favorite and actions menu as the archive card", () => {
    renderEmbeddedCard();

    expect(
      screen
        .getAllByRole("button")
        .map((button) => button.textContent || button.getAttribute("aria-label")),
    ).toEqual(["Додати цитату в улюблені", "Дії для цитати"]);
  });

  it("keeps the compact meta line", () => {
    renderEmbeddedCard({ chapter: "Розділ III", page: 87 });

    expect(screen.getByText("Розділ III · стор. 87")).toBeInTheDocument();
  });

  it("keeps the spoiler text out of the DOM until the full view opens", async () => {
    renderEmbeddedCard({ isSpoiler: true });

    expect(screen.queryByText(QUOTE_TEXT)).not.toBeInTheDocument();
    expect(screen.getByText(spoilerCopy.hidden)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showQuote }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(QUOTE_TEXT)).toBeInTheDocument();
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
  });

  it("offers the full-comment trigger once the comment outgrows the clamp", async () => {
    restoreMetrics = stubTextMetrics({ clientHeight: 100, scrollHeight: 500 });
    renderEmbeddedCard({ comment: LONG_COMMENT });

    await userEvent.click(screen.getByRole("button", { name: "Показати коментар повністю" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(LONG_COMMENT)).toBeInTheDocument();
  });
});
