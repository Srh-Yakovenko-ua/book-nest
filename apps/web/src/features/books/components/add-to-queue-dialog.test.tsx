import "@testing-library/jest-dom/vitest";
import type { BookView } from "@app/shared";
import type { ReactNode } from "react";

import { READING_QUEUE_ERROR_CODES } from "@app/shared";
import { act } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { AddToQueueDialog } from "./add-to-queue-dialog";
import { makeBookView } from "./book-details.fixtures";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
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

const add = messages.readingQueue.add;
const form = messages.common.form;
const addDialog = messages.books.details.queue.addDialog;
const item = messages.readingQueue.item;
const positionField = messages.readingQueue.position;
const fetchMock = vi.fn();
const onAdded = vi.fn();
const onOpenChange = vi.fn();

let resolveQueue: (response: Response) => void;

function deferQueue() {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    if (String(input).includes("/api/reading-queue")) {
      return new Promise<Response>((resolve) => {
        resolveQueue = resolve;
      });
    }
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function queueView(items: { book: BookView; position: number }[]) {
  return { count: items.length, items, totalCount: items.length, totalPagesCount: 0 };
}

function renderDialog(book: BookView, context: "detail" | "list" = "list") {
  return renderWithProviders(
    <AddToQueueDialog
      book={book}
      context={context}
      onAdded={onAdded}
      onOpenChange={onOpenChange}
      open
    />,
  );
}

function resolveQueueWith(items: { book: BookView; position: number }[]) {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    if (String(input).includes("/api/reading-queue")) {
      return Promise.resolve(jsonResponse(queueView(items)));
    }
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
}

function withItems(book: BookView, position: number) {
  return [
    { book: makeBookView({ id: "other-a", title: "Інша книга A" }), position: 1 },
    { book, position },
  ];
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AddToQueueDialog", () => {
  it("offers no submit until the queue count is known", async () => {
    deferQueue();
    const book = makeBookView({ id: "book-1", isInReadingQueue: false });
    renderDialog(book);

    expect(screen.queryByRole("button", { name: add.submit })).not.toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {
      resolveQueue(
        jsonResponse(
          queueView([{ book: makeBookView({ id: "other", title: "Інша" }), position: 1 }]),
        ),
      );
    });

    expect(await screen.findByRole("button", { name: add.submit })).toBeEnabled();
  });

  it("offers a retry when the queue did not load instead of calling it empty", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 400)));
    renderDialog(makeBookView({ id: "book-1", isInReadingQueue: false }));

    expect(await screen.findByRole("alert")).toHaveTextContent(form.errors.load);
    expect(screen.queryByText(addDialog.queueEmpty)).not.toBeInTheDocument();

    resolveQueueWith([{ book: makeBookView({ id: "other", title: "Інша" }), position: 1 }]);
    await userEvent.click(screen.getByRole("button", { name: messages.books.singlePicker.retry }));

    expect(await screen.findByText(/Зараз у черзі/)).toBeInTheDocument();
  });

  it("shows the book preview in the list context", async () => {
    const book = makeBookView({ id: "book-1", isInReadingQueue: false, title: "Книга у списку" });
    resolveQueueWith([{ book: makeBookView({ id: "other", title: "Інша" }), position: 1 }]);
    renderDialog(book, "list");

    expect(await screen.findByText("Книга у списку")).toBeInTheDocument();
  });

  it("omits the book preview in the detail context", async () => {
    const book = makeBookView({ id: "book-1", isInReadingQueue: false, title: "Книга деталей" });
    resolveQueueWith([{ book: makeBookView({ id: "other", title: "Інша" }), position: 1 }]);
    renderDialog(book, "detail");

    expect(await screen.findByText(/Зараз у черзі/)).toBeInTheDocument();
    expect(screen.queryByText("Книга деталей")).not.toBeInTheDocument();
  });

  it("shows the current queue size line", async () => {
    const book = makeBookView({ id: "book-1", isInReadingQueue: false });
    resolveQueueWith([{ book: makeBookView({ id: "other", title: "Інша" }), position: 1 }]);
    renderDialog(book, "detail");

    expect(await screen.findByText(/Зараз у черзі/)).toBeInTheDocument();
  });

  it("opens in move mode when the book is already queued", async () => {
    const book = makeBookView({ id: "book-1", isInReadingQueue: true, title: "Уже в черзі" });
    resolveQueueWith(withItems(book, 2));
    renderDialog(book, "detail");

    expect(await screen.findByText(addDialog.moveTitle)).toBeInTheDocument();
    expect(await screen.findByText(/вже в черзі/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: item.remove })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: addDialog.move })).toBeInTheDocument();
  });
});

describe("AddToQueueDialog removal in move mode", () => {
  const removeConfirm = messages.readingQueue.remove.confirm;

  function deleteRequests() {
    return fetchMock.mock.calls.filter(
      ([, init]) => String(init?.method ?? "GET").toUpperCase() === "DELETE",
    );
  }

  it("asks to confirm before removing a queued book with priority settings", async () => {
    const book = makeBookView({
      id: "book-1",
      isInReadingQueue: true,
      queuePriority: "high",
      title: "Уже в черзі",
    });
    resolveQueueWith(withItems(book, 2));
    renderDialog(book, "detail");

    await userEvent.click(await screen.findByRole("button", { name: item.remove }));

    const confirm = await screen.findByRole("alertdialog", { name: removeConfirm.title });
    expect(deleteRequests()).toHaveLength(0);

    await userEvent.click(within(confirm).getByRole("button", { name: removeConfirm.confirm }));

    await waitFor(() => expect(deleteRequests()).toHaveLength(1));
    expect(String(deleteRequests()[0]?.[0])).toContain("book-1");
  });
});

describe("AddToQueueDialog completion", () => {
  const book = makeBookView({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    isInReadingQueue: false,
    title: "Хрещений батько",
  });
  const queuedBook = makeBookView({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Дюна" });
  const queueAfterAdd = queueView([
    { book: queuedBook, position: 1 },
    { book, position: 2 },
  ]);

  let releaseAdd: (response: Response) => void;
  let respondToAdd: () => Promise<Response> | Response;

  async function readySubmitButton(name: string) {
    const submit = await screen.findByRole("button", { name });
    await waitFor(() => expect(submit).toBeEnabled());
    return submit;
  }

  function routeQueue(items: { book: BookView; position: number }[]) {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input), "http://localhost");
      const method = (init?.method ?? "GET").toUpperCase();
      if (pathname === "/api/reading-queue" && method === "GET")
        return Promise.resolve(jsonResponse(queueView(items)));
      if (pathname === "/api/reading-queue" && method === "POST")
        return Promise.resolve(respondToAdd());
      if (pathname === "/api/reading-queue/reorder" && method === "PUT")
        return Promise.resolve(jsonResponse(queueAfterAdd));
      return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
    });
  }

  function writeRequests(): { body: unknown; method: string; path: string }[] {
    return fetchMock.mock.calls
      .filter(([, init]) => String(init?.method ?? "GET").toUpperCase() !== "GET")
      .map(([input, init]) => ({
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
        method: String(init?.method).toUpperCase(),
        path: new URL(String(input), "http://localhost").pathname,
      }));
  }

  beforeEach(() => {
    respondToAdd = () => jsonResponse(queueAfterAdd);
  });

  it("reports the book as added once after a successful add", async () => {
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await userEvent.click(await readySubmitButton(add.submit));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onAdded).toHaveBeenCalledOnce();
    expect(writeRequests()).toEqual([
      { body: { bookId: book.id, placement: "end" }, method: "POST", path: "/api/reading-queue" },
    ]);
  });

  it("closes once a fresh queue confirms an add with an unread answer", async () => {
    respondToAdd = () => {
      routeQueue([
        { book: queuedBook, position: 1 },
        { book, position: 2 },
      ]);
      return jsonResponse({ message: "boom" }, 500);
    };
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await userEvent.click(await readySubmitButton(add.submit));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onAdded).toHaveBeenCalledOnce();
    expect(writeRequests()).toHaveLength(1);
  });

  it("asks before a chosen position is dropped", async () => {
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);
    await readySubmitButton(add.submit);
    await userEvent.click(screen.getByRole("radio", { name: positionField.start }));

    await userEvent.click(screen.getByRole("button", { name: form.cancel }));

    expect(await screen.findByText(messages.common.discardChanges.title)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps the move disabled while the book already stands in the chosen place", async () => {
    const movedBook = { ...book, isInReadingQueue: true };
    routeQueue([
      { book: queuedBook, position: 1 },
      { book: movedBook, position: 2 },
    ]);
    renderDialog(movedBook);

    expect(await screen.findByRole("button", { name: addDialog.move })).toBeDisabled();
    expect(screen.getByText(form.noChanges)).toBeInTheDocument();
  });

  it("does not report the book as added when it only moves within the queue", async () => {
    const movedBook = { ...book, isInReadingQueue: true };
    routeQueue([
      { book: movedBook, position: 1 },
      { book: queuedBook, position: 2 },
    ]);
    renderDialog(movedBook);

    await userEvent.click(await readySubmitButton(addDialog.move));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onAdded).not.toHaveBeenCalled();
    expect(writeRequests()).toEqual([
      {
        body: { order: [queuedBook.id, movedBook.id] },
        method: "PUT",
        path: "/api/reading-queue/reorder",
      },
    ]);
  });

  it("does not report the book as added when the queue already holds it", async () => {
    respondToAdd = () =>
      jsonResponse(
        { code: READING_QUEUE_ERROR_CODES.ALREADY_QUEUED, message: "Book is already queued" },
        409,
      );
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await userEvent.click(await readySubmitButton(add.submit));

    expect(await screen.findByText(add.duplicateToast)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("sends one add request and reports the book once when submit is double-clicked", async () => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await userEvent.dblClick(await readySubmitButton(add.submit));
    await waitFor(() => expect(writeRequests()).toHaveLength(1));

    await act(async () => {
      releaseAdd(jsonResponse(queueAfterAdd));
    });

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onAdded).toHaveBeenCalledOnce();
    expect(writeRequests()).toHaveLength(1);
  });

  it("parks focus on the dialog while the add is held, then returns it to the submit button after a rejection", async () => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);
    const dialog = screen.getByRole("dialog", { name: addDialog.title });

    await userEvent.click(await readySubmitButton(add.submit));
    await waitFor(() => expect(writeRequests()).toHaveLength(1));

    await waitFor(() => expect(dialog).toHaveFocus());

    await act(async () => {
      releaseAdd(jsonResponse({ message: "Rejected" }, 400));
    });

    await waitFor(() => expect(screen.getByRole("button", { name: add.submit })).toHaveFocus());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });

  it("marks the dialog busy while the add is held and clears it once the failed add returns", async () => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await userEvent.click(await readySubmitButton(add.submit));
    await waitFor(() => expect(writeRequests()).toHaveLength(1));

    expect(await screen.findByText(form.saving)).toBeInTheDocument();

    await act(async () => {
      releaseAdd(jsonResponse({ message: "Rejected" }, 400));
    });

    await waitFor(() => expect(screen.queryByText(form.saving)).not.toBeInTheDocument());
  });

  it("keeps the dialog open with its position controls locked while the add is held", async () => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await readySubmitButton(add.submit);
    await userEvent.click(screen.getByRole("radio", { name: positionField.specific }));
    await userEvent.type(screen.getByLabelText(positionField.positionLabel), "1");
    expect(screen.getByRole("button", { name: messages.common.close })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: add.submit }));
    await waitFor(() => expect(writeRequests()).toHaveLength(1));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: add.submit }));

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled();
    const placements = within(
      screen.getByRole("radiogroup", { name: positionField.legend }),
    ).getAllByRole("radio");
    for (const radio of placements) expect(radio).toBeDisabled();
    expect(screen.getByLabelText(positionField.positionLabel)).toBeDisabled();
    expect(writeRequests()).toHaveLength(1);
  });

  it("unlocks the dialog with the chosen position kept once the held add fails", async () => {
    respondToAdd = () =>
      new Promise<Response>((resolve) => {
        releaseAdd = resolve;
      });
    routeQueue([{ book: queuedBook, position: 1 }]);
    renderDialog(book);

    await readySubmitButton(add.submit);
    await userEvent.click(screen.getByRole("radio", { name: positionField.specific }));
    await userEvent.type(screen.getByLabelText(positionField.positionLabel), "1");
    await userEvent.click(screen.getByRole("button", { name: add.submit }));
    await waitFor(() => expect(writeRequests()).toHaveLength(1));

    await act(async () => {
      releaseAdd(jsonResponse({ message: "Rejected" }, 400));
    });

    await waitFor(() => expect(screen.getByRole("button", { name: add.submit })).toBeEnabled());
    const specific = screen.getByRole("radio", { name: positionField.specific });
    expect(specific).toBeEnabled();
    expect(specific).toBeChecked();
    expect(screen.getByLabelText(positionField.positionLabel)).toBeEnabled();
    expect(screen.getByLabelText(positionField.positionLabel)).toHaveValue("1");
    expect(screen.getByRole("button", { name: messages.common.close })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
