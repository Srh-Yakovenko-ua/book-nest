import "@testing-library/jest-dom/vitest";
import type { BookView } from "@app/shared";

import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { BookMultiSelectPicker } from "./book-multi-select-picker";

const copy = messages.books.multiPicker;
const pickerCopy = messages.books.singlePicker;
const NO_OPTIONS = "Немає що додати";

const DUNE = makeBookView({ id: "book-dune", title: "Дюна" });
const EMMA = makeBookView({ id: "book-emma", title: "Емма" });
const WITCHER = makeBookView({ id: "book-witcher", title: "Відьмак" });

type BooksAnswer = { items: BookView[]; page: number; pagesCount: number };

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();

let answerBooks: (url: URL) => Promise<Response> | Response;

beforeEach(() => {
  answerBooks = () => booksResponse({ items: [DUNE, EMMA], page: 1, pagesCount: 1 });
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) =>
    Promise.resolve(answerBooks(new URL(String(input), "http://localhost"))),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BookMultiSelectPicker stale results", () => {
  it("locks the rows and select-loaded until the typed term is answered", async () => {
    answerBooks = (url) =>
      url.searchParams.get("q") === "Відьмак"
        ? booksResponse({ items: [WITCHER], page: 1, pagesCount: 1 })
        : booksResponse({ items: [DUNE, EMMA], page: 1, pagesCount: 1 });
    renderWithProviders(<Host />);
    await userEvent.click(await screen.findByRole("checkbox", { name: /^Дюна/ }));

    await userEvent.type(screen.getByLabelText(pickerCopy.search), "Відьмак");

    expect(screen.getByRole("checkbox", { name: /^Емма/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Вибрати всі показані (1)" })).toBeDisabled();
    expect(removeButton("Дюна")).toBeEnabled();
    expect(await screen.findByRole("checkbox", { name: /^Відьмак/ })).toBeEnabled();
  });
});

describe("BookMultiSelectPicker selection", () => {
  it("keeps books chosen across terms and pages, and removes one that is off the page", async () => {
    answerBooks = (url) => {
      if (url.searchParams.get("q") === "Відьмак") {
        return booksResponse({ items: [WITCHER], page: 1, pagesCount: 1 });
      }
      return url.searchParams.get("pageNumber") === "2"
        ? booksResponse({ items: [EMMA], page: 2, pagesCount: 2 })
        : booksResponse({ items: [DUNE], page: 1, pagesCount: 2 });
    };
    renderWithProviders(<Host />);

    await userEvent.click(await screen.findByRole("checkbox", { name: /^Дюна/ }));
    await userEvent.click(screen.getByRole("button", { name: copy.loadMore }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /^Емма/ }));
    await userEvent.type(screen.getByLabelText(pickerCopy.search), "Відьмак");
    await userEvent.click(await screen.findByRole("checkbox", { name: /^Відьмак/ }));

    expect(selection()).toBe("book-dune,book-emma,book-witcher");
    expect(screen.queryByRole("checkbox", { name: /^Дюна/ })).not.toBeInTheDocument();

    await userEvent.click(removeButton("Дюна"));

    expect(selection()).toBe("book-emma,book-witcher");
  });

  it("counts only the books that are not selected yet", async () => {
    renderWithProviders(<Host />);
    await userEvent.click(await screen.findByRole("checkbox", { name: /^Дюна/ }));

    await userEvent.click(screen.getByRole("button", { name: "Вибрати всі показані (1)" }));

    expect(selection()).toBe("book-dune,book-emma");
    expect(screen.getByRole("button", { name: copy.allLoadedSelected })).toBeDisabled();
  });

  it("tells books with the same title and author apart by the edition", async () => {
    answerBooks = () =>
      booksResponse({
        items: [
          makeBookView({ id: "book-old", publicationYear: 1998, title: "Дюна" }),
          makeBookView({ id: "book-new", publicationYear: 2021, title: "Дюна" }),
        ],
        page: 1,
        pagesCount: 1,
      });
    renderWithProviders(<Host />);

    await userEvent.click(await screen.findByRole("checkbox", { name: /^Дюна.*2021/ }));

    expect(screen.getByRole("checkbox", { name: /^Дюна.*1998/ })).not.toBeChecked();
    expect(selection()).toBe("book-new");
  });
});

describe("BookMultiSelectPicker states", () => {
  it("offers a retry when the books did not load and recovers", async () => {
    answerBooks = () => new Response("{}", { status: 400 });
    renderWithProviders(<Host />);

    expect(await screen.findByRole("alert")).toHaveTextContent(pickerCopy.loadError);
    expect(screen.queryByText(NO_OPTIONS)).not.toBeInTheDocument();

    answerBooks = () => booksResponse({ items: [DUNE], page: 1, pagesCount: 1 });
    await userEvent.click(screen.getByRole("button", { name: pickerCopy.retry }));

    expect(await screen.findByRole("checkbox", { name: /^Дюна/ })).toBeInTheDocument();
  });

  it("retries only the page that failed and keeps the books chosen before it", async () => {
    let hasFailedPage = false;
    answerBooks = (url) => {
      if (url.searchParams.get("pageNumber") !== "2") {
        return booksResponse({ items: [DUNE], page: 1, pagesCount: 2 });
      }
      if (!hasFailedPage) {
        hasFailedPage = true;
        return new Response("{}", { status: 400 });
      }
      return booksResponse({ items: [EMMA], page: 2, pagesCount: 2 });
    };
    renderWithProviders(<Host />);
    await userEvent.click(await screen.findByRole("checkbox", { name: /^Дюна/ }));

    await userEvent.click(screen.getByRole("button", { name: copy.loadMore }));
    expect(await screen.findByRole("alert")).toHaveTextContent(pickerCopy.loadMoreError);
    expect(selection()).toBe("book-dune");
    fetchMock.mockClear();

    await userEvent.click(screen.getByRole("button", { name: pickerCopy.retry }));

    expect(await screen.findByRole("checkbox", { name: /^Емма/ })).toBeInTheDocument();
    expect(selection()).toBe("book-dune");
    expect(
      fetchMock.mock.calls.map(([input]) =>
        new URL(String(input), "http://localhost").searchParams.get("pageNumber"),
      ),
    ).toEqual(["2"]);
  });

  it("clears a search without matches from the empty state", async () => {
    answerBooks = (url) =>
      booksResponse({
        items: url.searchParams.has("q") ? [] : [DUNE],
        page: 1,
        pagesCount: 1,
      });
    renderWithProviders(<Host />);
    await screen.findByRole("checkbox", { name: /^Дюна/ });
    const search = screen.getByLabelText(pickerCopy.search);
    await userEvent.type(search, "zzz");
    expect(await screen.findByText(pickerCopy.noMatch)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: messages.common.collection.search.clear }),
    );

    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(await screen.findByRole("checkbox", { name: /^Дюна/ })).toBeInTheDocument();
  });

  it("shows the caller's explanation when there is nothing to choose from", async () => {
    answerBooks = () => booksResponse({ items: [], page: 1, pagesCount: 0 });
    renderWithProviders(<Host />);

    expect(await screen.findByText(NO_OPTIONS)).toBeInTheDocument();
  });
});

function booksResponse({ items, page, pagesCount }: BooksAnswer): Response {
  return new Response(
    JSON.stringify({ items, page, pagesCount, pageSize: 24, totalCount: items.length }),
    { headers: { "Content-Type": "application/json" }, status: 200 },
  );
}

function Host() {
  const [selected, setSelected] = useState<BookView[]>([]);
  return (
    <>
      <BookMultiSelectPicker
        noOptions={NO_OPTIONS}
        onSelectedChange={setSelected}
        selected={selected}
      />
      <output data-testid="selection">{selected.map(({ id }) => id).join(",")}</output>
    </>
  );
}

function removeButton(title: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^Прибрати з вибраних: ${title}`) });
}

function selection(): string {
  return screen.getByTestId("selection").textContent ?? "";
}
