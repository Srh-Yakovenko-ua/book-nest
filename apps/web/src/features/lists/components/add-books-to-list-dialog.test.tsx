import "@testing-library/jest-dom/vitest";

import type { BookView } from "@app/shared";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  makeBookDetailsView,
  makeBookView,
} from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { AddBooksToListDialog } from "./add-books-to-list-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), success: vi.fn() }),
}));

const copy = messages.lists.addBooks;
const pickerCopy = messages.books.singlePicker;
const discard = messages.common.discardChanges;

const fetchMock = vi.fn();

let listedBookIds: string[];
let respondToAdd: () => Response;
let booksResult: BookView[];

function addCall() {
  return addCalls()[0] as [string, RequestInit] | undefined;
}

function addCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/lists") && (init?.method ?? "GET").toUpperCase() === "POST",
  );
}

function booksCall() {
  return fetchMock.mock.calls.find(([url]) => String(url).includes("/api/books")) as
    [string, RequestInit] | undefined;
}

function booksPage(items: BookView[]) {
  return { items, page: 1, pagesCount: 1, pageSize: 24, totalCount: items.length };
}

function checkboxAt(index: number): HTMLElement {
  const checkbox = screen.getAllByRole("checkbox")[index];
  if (checkbox === undefined) throw new Error(`no checkbox at index ${index}`);
  return checkbox;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog(onOpenChange = vi.fn()) {
  return renderWithProviders(
    <AddBooksToListDialog listId="list-1" onOpenChange={onOpenChange} open />,
  );
}

beforeEach(() => {
  listedBookIds = [];
  respondToAdd = () => jsonResponse({ added: 1, bookCount: 1 });
  booksResult = [
    makeBookView({ id: "book-one", title: "Перша книга" }),
    makeBookView({ id: "book-free", title: "Вільна книга" }),
  ];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/lists") && method === "POST") return Promise.resolve(respondToAdd());
    const read = booksResult.find(({ id }) => url.endsWith(`/api/books/${id}`));
    if (read !== undefined) {
      const lists = listedBookIds.includes(read.id)
        ? [{ description: null, id: "list-1", name: "Осіннє читання" }]
        : [];
      return Promise.resolve(jsonResponse(makeBookDetailsView({ ...read, lists })));
    }
    if (url.includes("/api/books")) return Promise.resolve(jsonResponse(booksPage(booksResult)));
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AddBooksToListDialog", () => {
  it("asks the server to exclude the books already in the list", async () => {
    renderDialog();
    await screen.findByText("Вільна книга");

    expect(String(booksCall()?.[0])).toContain("notInList=list-1");
  });

  it("keeps the submit action disabled until a book is selected", async () => {
    renderDialog();
    await screen.findByText("Вільна книга");

    expect(screen.getByRole("button", { name: "Додати книги" })).toBeDisabled();

    await userEvent.click(checkboxAt(1));

    expect(screen.getByRole("button", { name: "Додати 1 книгу" })).toBeEnabled();
    expect(screen.getByText("Вибрано книг: 1")).toBeInTheDocument();
  });

  it("selects every loaded book and says how many that is", async () => {
    renderDialog();
    await screen.findByText("Вільна книга");

    await userEvent.click(screen.getByRole("button", { name: "Вибрати всі показані (2)" }));

    expect(screen.getByText("Вибрано книг: 2")).toBeInTheDocument();
  });

  it("adds the selected books, confirms with a toast and closes", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 1 книгу" }));

    await waitFor(() => expect(addCall()).toBeDefined());
    expect(String(addCall()?.[0])).toContain("/api/lists/list-1/books");
    expect(JSON.parse(String(addCall()?.[1].body))).toEqual({ bookIds: ["book-free"] });
    expect(toast.success).toHaveBeenCalledWith("1 книгу додано до списку");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("keeps the dialog open when the add fails", async () => {
    const onOpenChange = vi.fn();
    respondToAdd = () => jsonResponse({ message: "boom" }, 400);
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 1 книгу" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.lists.details.toast.error);
    expect(screen.getByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("says nothing changed when every chosen book was already listed", async () => {
    const onOpenChange = vi.fn();
    listedBookIds = ["book-free"];
    respondToAdd = () => jsonResponse({ added: 0, bookCount: 1 });
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 1 книгу" }));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(copy.unchanged));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(await screen.findByText("Вибрано книг: 0")).toBeInTheDocument();
  });

  it("keeps only the books a partial result left out", async () => {
    const onOpenChange = vi.fn();
    listedBookIds = ["book-one"];
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(screen.getByRole("button", { name: "Вибрати всі показані (2)" }));
    await userEvent.click(screen.getByRole("button", { name: "Додати 2 книги" }));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Додано: 1. Не додано: 1."));
    expect(await screen.findByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Прибрати з вибраних: Вільна книга/ }),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(addCalls()).toHaveLength(1);
  });

  it("checks an unread result instead of sending the books again", async () => {
    const onOpenChange = vi.fn();
    respondToAdd = () => jsonResponse({ message: "boom" }, 500);
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 1 книгу" }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(addCalls()).toHaveLength(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps a book chosen after an unread result when the check finds the rest saved", async () => {
    const onOpenChange = vi.fn();
    respondToAdd = () => jsonResponse({ message: "boom" }, 500);
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");
    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 1 книгу" }));
    await screen.findByText(messages.common.outcome.unresolved);

    await userEvent.click(checkboxAt(0));
    listedBookIds = ["book-free"];
    await userEvent.click(screen.getByRole("button", { name: messages.common.outcome.check }));

    expect(await screen.findByText("Вибрано книг: 1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Прибрати з вибраних: Перша книга/ }),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(addCalls()).toHaveLength(1);
  });

  it("closes after a check that finds everything saved even if a book was deselected", async () => {
    const onOpenChange = vi.fn();
    respondToAdd = () => jsonResponse({ message: "boom" }, 500);
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");
    await userEvent.click(checkboxAt(0));
    await userEvent.click(checkboxAt(1));
    await userEvent.click(screen.getByRole("button", { name: "Додати 2 книги" }));
    await screen.findByText(messages.common.outcome.unresolved);

    await userEvent.click(checkboxAt(0));
    listedBookIds = ["book-one", "book-free"];
    await userEvent.click(screen.getByRole("button", { name: messages.common.outcome.check }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("closes at once while nothing is selected", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText(discard.title)).not.toBeInTheDocument();
  });

  it("asks before dropping a selection", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    await screen.findByText("Вільна книга");
    await userEvent.click(checkboxAt(1));

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByText(discard.title)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: discard.confirm }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("tells a search without matches from a library without books to add", async () => {
    booksResult = [];
    renderDialog();
    expect(await screen.findByText(pickerCopy.empty)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(pickerCopy.search), "zzz");

    expect(await screen.findByText(pickerCopy.noMatch)).toBeInTheDocument();
    expect(screen.queryByText(pickerCopy.empty)).not.toBeInTheDocument();
  });
});
