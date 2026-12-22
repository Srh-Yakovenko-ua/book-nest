import "@testing-library/jest-dom/vitest";

import type { BookView, Nullable } from "@app/shared";
import type { FormEvent } from "react";

import { act } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type { BookSelectOption } from "../model/book-select-option";
import type { BookSingleSelectPickerLabels } from "./book-single-select-picker";

import { makeBookView } from "./book-details.fixtures";
import { BookSingleSelectPicker } from "./book-single-select-picker";

const LABELS: BookSingleSelectPickerLabels = {
  change: "Змінити",
  collapse: "Згорнути",
  empty: "Книг не знайдено",
  loadError: "Не вдалося завантажити книги",
  loading: "Шукаємо книги...",
  loadMoreError: "Не вдалося завантажити більше книг",
  results: "Ваші книги",
  resultsCount: (count: number) => `Показано ${count} книг`,
  retry: "Спробувати ще раз",
  search: "Пошук за назвою або автором",
};

const PICKER_FIELD_LABEL = "Книга";

const VISIBLE_COPY = "p:not([role=status])";

const bookOptionName = (index: number) => `Книга ${index} Автор ${index}`;

const LIST_METRICS = { clientHeight: 240, scrollHeight: 1200 } as const;
const MEASURED_PROPERTIES = ["clientHeight", "scrollHeight", "scrollTop"] as const;

const fetchMock = vi.fn();
const onChange = vi.fn();

let respondToBooks: (params: URLSearchParams) => Response;
let scrollTop = 0;
let restoreMetrics: () => void = () => undefined;

async function bookRow(index: number): Promise<HTMLElement> {
  return screen.findByRole("radio", { name: bookOptionName(index) });
}

function booksPage(items: BookView[], page = 1, pagesCount = 1): Response {
  return new Response(
    JSON.stringify({
      items,
      page,
      pagesCount,
      pageSize: 20,
      totalCount: pagesCount * 20,
    }),
    { headers: { "Content-Type": "application/json" } },
  );
}

async function holdArrowDown() {
  await userEvent.keyboard("{ArrowDown>}");
  await userEvent.keyboard("{/ArrowDown}");
}

function listParams(): URLSearchParams[] {
  return fetchMock.mock.calls.map(
    ([input]) => new URL(String(input), "http://localhost").searchParams,
  );
}

function makeBook(index: number): BookView {
  return makeBookView({
    authors: [{ id: `author-${index}`, name: `Автор ${index}` }],
    id: `book-${index}`,
    title: `Книга ${index}`,
  });
}

function PickerHarness({
  excludedBookIds,
  initialValue = null,
  required = false,
}: {
  excludedBookIds?: readonly string[];
  initialValue?: Nullable<BookSelectOption>;
  required?: boolean;
}) {
  const [value, setValue] = useState<Nullable<BookSelectOption>>(initialValue);

  return (
    <>
      <label htmlFor="picker" id="picker-label">
        Книга
      </label>
      <BookSingleSelectPicker
        excludedBookIds={excludedBookIds}
        id="picker"
        labelledBy="picker-label"
        labels={LABELS}
        onChange={(book) => {
          onChange(book);
          setValue(toOption(book));
        }}
        required={required}
        value={value}
      />
      <button type="button">Наступне поле</button>
    </>
  );
}

async function scrollListToBottom() {
  const wheel = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    deltaY: LIST_METRICS.scrollHeight - LIST_METRICS.clientHeight,
  });

  await act(async () => {
    screen.getByRole("radiogroup").dispatchEvent(wheel);
  });
}

function searchInput(): HTMLElement {
  return screen.getByRole("textbox", { name: LABELS.search });
}

async function selectBook(index: number) {
  await userEvent.click(await bookRow(index));
}

function stubListMetrics() {
  const original = MEASURED_PROPERTIES.map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  );

  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => LIST_METRICS.clientHeight,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => LIST_METRICS.scrollHeight,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
    set: (next: number) => {
      scrollTop = next;
    },
  });

  restoreMetrics = () => {
    for (const [name, descriptor] of original) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
        continue;
      }
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    }
  };
}

function toOption(book: BookView): BookSelectOption {
  return {
    authorName: book.authors[0]?.name ?? "",
    cover: book.cover ?? null,
    id: book.id,
    title: book.title,
  };
}

beforeEach(() => {
  scrollTop = 0;
  stubListMetrics();

  respondToBooks = () => booksPage([makeBook(1), makeBook(2)]);

  onChange.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.startsWith("/api/books?")) return Promise.reject(new Error(`unexpected GET ${url}`));
    return Promise.resolve(respondToBooks(new URL(url, "http://localhost").searchParams));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  restoreMetrics();
  restoreMetrics = () => undefined;
  vi.unstubAllGlobals();
});

describe("BookSingleSelectPicker query params", () => {
  it("asks the library for the first page sorted by title", async () => {
    renderWithProviders(<PickerHarness />);

    await screen.findByRole("radio", { name: bookOptionName(1) });

    const [first] = listParams();
    if (first === undefined) throw new Error("no library request was sent");
    expect(first.get("sort")).toBe("title_asc");
    expect(first.get("pageSize")).toBe("20");
    expect(first.get("pageNumber")).toBe("1");
    expect(first.get("q")).toBeNull();
  });

  it("sends the typed search to the backend once the debounce elapses", async () => {
    renderWithProviders(<PickerHarness />);
    await screen.findByRole("radio", { name: bookOptionName(1) });

    await userEvent.type(searchInput(), "Дюна");

    await waitFor(() => expect(listParams().map((params) => params.get("q"))).toContain("Дюна"));
  });
});

describe("BookSingleSelectPicker results", () => {
  it("renders the empty copy once when the library returns nothing", async () => {
    respondToBooks = () => booksPage([]);

    renderWithProviders(<PickerHarness />);

    await screen.findByText("Книг не знайдено", { selector: VISIBLE_COPY });
    expect(screen.getAllByText("Книг не знайдено", { selector: VISIBLE_COPY })).toHaveLength(1);
  });

  it("shows the load error when the library request fails", async () => {
    respondToBooks = () => new Response("boom", { status: 500 });

    renderWithProviders(<PickerHarness />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Не вдалося завантажити книги");
  });

  it("retries the first page from the load error instead of showing the empty copy", async () => {
    respondToBooks = () => new Response("boom", { status: 500 });

    renderWithProviders(<PickerHarness />);

    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.loadError);
    expect(screen.queryByText(LABELS.empty)).not.toBeInTheDocument();

    respondToBooks = () => booksPage([makeBook(1), makeBook(2)]);
    await userEvent.click(screen.getByRole("button", { name: LABELS.retry }));

    expect(await bookRow(1)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows search progress, not the old empty copy, while the next search loads", async () => {
    respondToBooks = () => booksPage([]);

    renderWithProviders(<PickerHarness />);
    await screen.findByText(LABELS.empty, { selector: VISIBLE_COPY });

    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    await userEvent.type(searchInput(), "Дюна");

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(LABELS.loading));
    expect(screen.queryByText(LABELS.empty, { selector: VISIBLE_COPY })).not.toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker excluded books", () => {
  it("leaves the excluded books out of the results", async () => {
    respondToBooks = () => booksPage([makeBook(1), makeBook(2), makeBook(3)]);

    renderWithProviders(<PickerHarness excludedBookIds={["book-2"]} />);

    await screen.findByRole("radio", { name: bookOptionName(1) });
    expect(screen.getByRole("radio", { name: bookOptionName(3) })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: bookOptionName(2) })).not.toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker selection independence", () => {
  it("keeps the selected book when a new search replaces the results", async () => {
    renderWithProviders(<PickerHarness />);
    await selectBook(1);
    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));

    respondToBooks = () => booksPage([makeBook(3)]);
    await userEvent.type(searchInput(), "Дюна");
    await screen.findByRole("radio", { name: bookOptionName(3) });

    expect(onChange).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: LABELS.collapse }));
    expect(screen.getByText("Книга 1")).toBeInTheDocument();
  });

  it("keeps the selected book when the search is cleared", async () => {
    renderWithProviders(<PickerHarness />);
    await selectBook(1);
    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));
    await userEvent.type(searchInput(), "Дюна");

    await userEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(searchInput()).toHaveValue("");
    expect(await screen.findByRole("radio", { name: bookOptionName(1) })).toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reopens the list with an empty search after a searched pick", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    await userEvent.type(searchInput(), "Кни");
    await waitFor(async () => expect(await bookRow(1)).toBeEnabled());

    await selectBook(1);
    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));

    expect(searchInput()).toHaveValue("");
  });

  it("keeps the original book when the change is cancelled with Escape", async () => {
    const escapedToParent = vi.fn();
    document.addEventListener("keydown", escapedToParent, { capture: true });
    renderWithProviders(<PickerHarness initialValue={toOption(makeBook(1))} />);
    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));
    await bookRow(2);
    escapedToParent.mockClear();

    await userEvent.keyboard("{Escape}");
    document.removeEventListener("keydown", escapedToParent, { capture: true });

    expect(screen.getByText("Книга 1")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: LABELS.search })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: LABELS.change })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    expect(escapedToParent).not.toHaveBeenCalled();
  });

  it("collapses to the selected book and reopens the list on Змінити", async () => {
    renderWithProviders(<PickerHarness />);

    await selectBook(1);

    expect(screen.queryByRole("textbox", { name: LABELS.search })).not.toBeInTheDocument();
    expect(screen.getByText("Книга 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));
    expect(searchInput()).toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker stale rows", () => {
  it("does not pick a row of the previous search", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));

    await userEvent.type(searchInput(), "Дюна");

    const staleRow = await bookRow(1);
    expect(staleRow).toBeDisabled();
    await userEvent.click(staleRow);
    await userEvent.click(screen.getByText("Книга 1"));
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() => expect(listParams().map((params) => params.get("q"))).toContain("Дюна"));
    expect(await bookRow(1)).toBeDisabled();
    await userEvent.click(screen.getByText("Книга 1"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the load error and no empty copy when a search fails", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    respondToBooks = () => new Response("boom", { status: 500 });

    await userEvent.type(searchInput(), "Дюна");

    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.loadError);
    expect(screen.queryByText(LABELS.empty)).not.toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker same-title books", () => {
  it("tells two editions apart in the list and on the selected card", async () => {
    const edition = (id: string, publicationYear: number) => ({
      ...makeBook(1),
      id,
      publicationYear,
      publisher: null,
      series: null,
    });
    respondToBooks = () => booksPage([edition("book-old", 1984), edition("book-new", 2021)]);
    renderWithProviders(<PickerHarness />);

    await userEvent.click(await screen.findByRole("radio", { name: /2021/ }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: "book-new" }));
    expect(screen.getByText("2021")).toBeInTheDocument();
  });

  it("adds no edition line to a title that is unique", async () => {
    respondToBooks = () => booksPage([{ ...makeBook(1), publicationYear: 1984 }, makeBook(2)]);
    renderWithProviders(<PickerHarness />);
    await bookRow(1);

    expect(screen.queryByText(/1984/)).not.toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker paging", () => {
  it("appends the next page when the list is scrolled to the bottom", async () => {
    const firstPage = [makeBook(1), makeBook(2)];
    const secondPage = [makeBook(21), makeBook(22)];
    respondToBooks = (params) =>
      params.get("pageNumber") === "2" ? booksPage(secondPage, 2, 2) : booksPage(firstPage, 1, 2);

    renderWithProviders(<PickerHarness />);
    await screen.findByRole("radio", { name: bookOptionName(1) });

    expect(
      screen.queryByRole("button", { name: /показати ще|завантажити ще/i }),
    ).not.toBeInTheDocument();
    expect(listParams()).toHaveLength(1);

    await scrollListToBottom();

    await screen.findByRole("radio", { name: bookOptionName(21) });
    expect(screen.getByRole("radio", { name: bookOptionName(1) })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
  });

  it("drops the previous search rows when the search changes", async () => {
    respondToBooks = (params) =>
      params.get("q") === null ? booksPage([makeBook(1), makeBook(2)]) : booksPage([makeBook(3)]);

    renderWithProviders(<PickerHarness />);
    await screen.findByRole("radio", { name: bookOptionName(1) });

    await userEvent.type(searchInput(), "Книга 3");

    await screen.findByRole("radio", { name: bookOptionName(3) });
    expect(screen.queryByRole("radio", { name: bookOptionName(1) })).not.toBeInTheDocument();
    expect(screen.queryByText("Книга 2")).not.toBeInTheDocument();
  });

  it("keeps the loaded rows and offers a retry when the next page fails", async () => {
    let isNextPageBroken = true;
    respondToBooks = (params) => {
      if (params.get("pageNumber") !== "2") return booksPage([makeBook(1), makeBook(2)], 1, 2);
      if (isNextPageBroken) return new Response("boom", { status: 500 });
      return booksPage([makeBook(21)], 2, 2);
    };

    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    await scrollListToBottom();

    expect(await screen.findByRole("alert")).toHaveTextContent(LABELS.loadMoreError);
    expect(screen.queryByText(LABELS.loadError)).not.toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);

    isNextPageBroken = false;
    await userEvent.click(screen.getByRole("button", { name: LABELS.retry }));

    expect(await bookRow(21)).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("BookSingleSelectPicker keyboard browsing", () => {
  it("moves through the rows with the arrow keys without picking", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);

    await userEvent.tab();
    await userEvent.tab();
    await holdArrowDown();

    expect(onChange).not.toHaveBeenCalled();
    expect(searchInput()).toBeInTheDocument();
    expect(await bookRow(2)).toHaveFocus();
  });

  it.each([
    { key: "Enter", press: "{Enter}" },
    { key: "Space", press: " " },
  ])("picks the focused row on $key and never submits the form around it", async ({ press }) => {
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    renderWithProviders(
      <form onSubmit={onSubmit}>
        <PickerHarness />
        <button type="submit">Зберегти</button>
      </form>,
    );
    await bookRow(1);
    await userEvent.type(searchInput(), "{Enter}");
    await userEvent.tab();
    await holdArrowDown();

    await userEvent.keyboard(press);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: "book-2" }));
    expect(screen.getByRole("button", { name: LABELS.change })).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("moves focus to the change button when a row is picked with the pointer", async () => {
    renderWithProviders(<PickerHarness />);

    await selectBook(1);

    expect(screen.getByRole("button", { name: LABELS.change })).toHaveFocus();
  });

  it("moves focus into the search field when the selection is reopened", async () => {
    renderWithProviders(<PickerHarness />);
    await selectBook(1);

    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));

    expect(searchInput()).toHaveFocus();
  });

  it("collapses to the selected book once focus leaves the picker", async () => {
    renderWithProviders(<PickerHarness initialValue={toOption(makeBook(1))} />);
    await userEvent.click(screen.getByRole("button", { name: LABELS.change }));
    await bookRow(2);

    await userEvent.click(screen.getByRole("button", { name: "Наступне поле" }));

    expect(screen.queryByRole("textbox", { name: LABELS.search })).not.toBeInTheDocument();
    expect(screen.getByText("Книга 1")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("BookSingleSelectPicker announcements", () => {
  it("names the search field by its purpose, not by the group label", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);

    const group = screen.getByRole("group", { name: PICKER_FIELD_LABEL });
    expect(group).toContainElement(searchInput());
  });

  it("announces the result count of the first page", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);

    expect(screen.getByRole("status")).toHaveTextContent("Показано 2 книг");
  });

  it("announces an empty result", async () => {
    respondToBooks = () => booksPage([]);

    renderWithProviders(<PickerHarness />);

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(LABELS.empty));
  });

  it("announces the search while the stale rows stay in the list", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    respondToBooks = () => booksPage([makeBook(3)]);

    await userEvent.type(searchInput(), "Дюна");

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Шукаємо книги..."));
    expect(screen.getByRole("radio", { name: bookOptionName(1) })).toBeInTheDocument();
  });

  it("announces the grown result count after an infinite-scroll append", async () => {
    const firstPage = [makeBook(1), makeBook(2)];
    const secondPage = [makeBook(21), makeBook(22)];
    respondToBooks = (params) =>
      params.get("pageNumber") === "2" ? booksPage(secondPage, 2, 2) : booksPage(firstPage, 1, 2);

    renderWithProviders(<PickerHarness />);
    await bookRow(1);
    expect(screen.getByRole("status")).toHaveTextContent("Показано 2 книг");

    await scrollListToBottom();

    await screen.findByRole("radio", { name: bookOptionName(21) });
    expect(screen.getByRole("status")).toHaveTextContent("Показано 4 книг");
  });
});

describe("BookSingleSelectPicker required state", () => {
  it("tells assistive tech the radiogroup must be answered", async () => {
    renderWithProviders(<PickerHarness required />);
    await bookRow(1);

    expect(screen.getByRole("radiogroup", { name: LABELS.results })).toHaveAttribute(
      "aria-required",
      "true",
    );
  });

  it("leaves the radiogroup optional when the field is not required", async () => {
    renderWithProviders(<PickerHarness />);
    await bookRow(1);

    expect(screen.getByRole("radiogroup", { name: LABELS.results })).toHaveAttribute(
      "aria-required",
      "false",
    );
  });
});

describe("BookSingleSelectPicker collapsed value", () => {
  it("describes the change button with the selected book", async () => {
    renderWithProviders(<PickerHarness />);

    await selectBook(1);

    expect(screen.getByRole("button", { name: LABELS.change })).toHaveAccessibleDescription(
      /Книга 1/,
    );
  });
});
