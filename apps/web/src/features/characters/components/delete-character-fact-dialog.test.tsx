import "@testing-library/jest-dom/vitest";
import type { BookCharacterView, CharacterAggregateFactView } from "@app/shared";
import type { ReactNode } from "react";

import { CHARACTER_FACT_ERROR_CODES } from "@app/shared";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import type { CharacterBookContext } from "../model/character-book-context";

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterFact,
} from "../model/characters.fixtures";
import { CharacterFactsList } from "./character-facts-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type FactsListContext = Extract<CharacterBookContext, { kind: "book" } | { kind: "global" }>;

mockIntersectionObserver();

const FACTS_PATH = "/api/characters/char-1/facts";
const FACT_PATH = /^\/api\/books\/(?<bookId>[^/]+)\/characters\/char-1\/facts\/(?<factId>[^/]+)$/;

const firstBook = makeCharacterAppearanceBook({ id: "book-1", title: "Останнє бажання" });
const secondBook = makeCharacterAppearanceBook({ id: "book-2", title: "Меч призначення" });

const silverSword = factIn(firstBook, { id: "fact-1", title: "Срібний меч" });
const wolfMedallion = factIn(firstBook, { id: "fact-2", title: "Медальйон школи Вовка" });
const roach = factIn(secondBook, { id: "fact-3", title: "Плотва" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let deletedFromBooks: string[];
let deleteRequests: string[];
let listRequestCount: number;
let respondToDelete: (factId: string) => Promise<Response>;
let storedFacts: CharacterAggregateFactView[];

function appearanceIn(book: { id: string; title: string }): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook(book),
    bookId: book.id,
    id: `appearance-${book.id}`,
  });
}

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function factHeading(title: string): HTMLElement {
  return screen.getByRole("heading", { hidden: true, level: 3, name: title });
}

function factIn(
  book: { id: string; title: string },
  overrides: { id: string; title: string },
): CharacterAggregateFactView {
  return { ...makeCharacterFact(overrides), book: { id: book.id, title: book.title } };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openDeleteFor(title: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: `Дії з фактом «${title}»` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Видалити факт" }));
  return screen.findByRole("alertdialog", { name: "Видалити факт?" });
}

function removeStored(factId: string) {
  storedFacts = storedFacts.filter((fact) => fact.id !== factId);
}

async function renderList({
  appearances = [appearanceIn(firstBook), appearanceIn(secondBook)],
  context = { kind: "global" },
}: { appearances?: BookCharacterView[]; context?: FactsListContext } = {}) {
  renderWithProviders(
    <NuqsTestingAdapter>
      <CharacterFactsList
        appearances={appearances}
        characterId="char-1"
        characterTotal={null}
        context={context}
        onSelectBook={vi.fn()}
        unfilteredTotal={null}
      />
      <Toaster />
    </NuqsTestingAdapter>,
  );
  await screen.findByRole("heading", { level: 3, name: "Срібний меч" });
}

beforeEach(() => {
  deletedFromBooks = [];
  deleteRequests = [];
  listRequestCount = 0;
  storedFacts = [silverSword, wolfMedallion, roach];
  respondToDelete = (factId) => {
    removeStored(factId);
    return Promise.resolve(new Response(null, { status: 204 }));
  };

  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === FACTS_PATH) {
      listRequestCount += 1;
      return Promise.resolve(
        jsonResponse({
          items: storedFacts,
          page: 1,
          pagesCount: 1,
          pageSize: 20,
          totalCount: storedFacts.length,
        }),
      );
    }
    const factPath = FACT_PATH.exec(url.pathname)?.groups;
    const factId = factPath?.factId;
    if (factId !== undefined && init?.method === "DELETE") {
      deletedFromBooks.push(factPath?.bookId ?? "");
      deleteRequests.push(factId);
      return respondToDelete(factId);
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
});

describe("DeleteCharacterFactDialog in the facts list", () => {
  it("uses one confirmation for the whole list that follows the fact it was opened for", async () => {
    await renderList();
    const firstDialog = await openDeleteFor("Срібний меч");
    await userEvent.click(within(firstDialog).getByRole("button", { name: "Скасувати" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    await openDeleteFor("Плотва");

    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(screen.getByRole("alertdialog")).toHaveTextContent("«Плотва»");
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Срібний меч");
  });

  it("names the fact that will be deleted", async () => {
    await renderList();

    const dialog = await openDeleteFor("Медальйон школи Вовка");

    expect(
      within(dialog).getByText(
        "Факт «Медальйон школи Вовка» буде видалено назавжди. Цю дію не можна скасувати.",
      ),
    ).toBeInTheDocument();
  });

  it("deletes the confirmed fact and removes its card", async () => {
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteRequests).toEqual(["fact-2"]);
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "Медальйон школи Вовка" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("sends one delete when the confirmation is clicked twice", async () => {
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.dblClick(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteRequests).toEqual(["fact-2"]);
  });

  it("deletes a fact through the book it belongs to", async () => {
    await renderList();
    const dialog = await openDeleteFor("Плотва");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() => expect(deleteRequests).toEqual(["fact-3"]));
    expect(deletedFromBooks).toEqual(["book-2"]);
  });

  it("deletes the fact of the only book through that book", async () => {
    storedFacts = [silverSword, wolfMedallion];
    const onlyAppearance = appearanceIn(firstBook);
    await renderList({
      appearances: [onlyAppearance],
      context: { appearance: onlyAppearance, kind: "book" },
    });
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() => expect(deleteRequests).toEqual(["fact-2"]));
    expect(deletedFromBooks).toEqual(["book-1"]);
  });

  it("disables both actions while the delete is in flight", async () => {
    const pendingDelete = deferredResponse();
    respondToDelete = () => pendingDelete.promise;
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    expect(await within(dialog).findByRole("button", { name: "Видаляємо…" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Скасувати" })).toBeDisabled();
    pendingDelete.release(new Response(null, { status: 204 }));
  });

  it("keeps the dialog and the card when the server rejects the delete", async () => {
    respondToDelete = () => Promise.resolve(jsonResponse({ message: "conflict" }, 409));
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Видалити факт" })).toBeEnabled(),
    );
    expect(deleteRequests).toEqual(["fact-2"]);
    expect(screen.getByRole("alertdialog", { name: "Видалити факт?" })).toBeInTheDocument();
    expect(factHeading("Медальйон школи Вовка")).toBeInTheDocument();
  });

  it("explains a rejected delete inside the dialog", async () => {
    respondToDelete = () => Promise.resolve(jsonResponse({ message: "conflict" }, 409));
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Не вдалося видалити факт");
  });

  it("closes, admits an unknown outcome and refreshes the list when the server fails", async () => {
    respondToDelete = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(listRequestCount).toBe(2));
    expect(screen.queryByText("Не вдалося видалити факт")).not.toBeInTheDocument();
    expect(factHeading("Медальйон школи Вовка")).toBeInTheDocument();
  });

  it("clears the inline error when the dialog is reopened", async () => {
    respondToDelete = () => Promise.resolve(jsonResponse({ message: "conflict" }, 409));
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");
    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));
    await within(dialog).findByRole("alert");
    await userEvent.click(within(dialog).getByRole("button", { name: "Скасувати" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    const reopened = await openDeleteFor("Медальйон школи Вовка");

    expect(within(reopened).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("refreshes the list when the fact was already deleted elsewhere", async () => {
    respondToDelete = (factId) => {
      removeStored(factId);
      return Promise.resolve(
        jsonResponse({ code: CHARACTER_FACT_ERROR_CODES.notFound, message: "Fact not found" }, 404),
      );
    };
    await renderList();
    const dialog = await openDeleteFor("Медальйон школи Вовка");

    await userEvent.click(within(dialog).getByRole("button", { name: "Видалити факт" }));

    await waitFor(() => expect(listRequestCount).toBe(2));
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "Медальйон школи Вовка" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
