import type { ComponentProps } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { BookDetailsActionsMenu } from "./book-details-actions-menu";
import { makeBookView } from "./book-details.fixtures";

const { routerReplace } = vi.hoisted(() => ({ routerReplace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: routerReplace }),
}));

const MENU_NAME = messages.books.details.actions.menu;
const actionCopy = messages.books.details.actions;
const STATUS_ITEM = messages.books.details.reading.intents.editStatus;
const EMPTY_QUEUE = { count: 0, items: [], totalCount: 0, totalPagesCount: 0 };
const queuedBook = makeBookView({ isInReadingQueue: true, readingStatus: "not_started" });
const QUEUE_REMOVAL = {
  ...EMPTY_QUEUE,
  removed: { bookId: queuedBook.id, guardVersion: 1, previousPosition: 1 },
};
const deleteConfirm = messages.books.deleteConfirm;
const otherBook = makeBookView({
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  title: "Меч призначення",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToBookDelete: () => Promise<Response> | Response;
let respondToQueueRemoval: () => Promise<Response> | Response;

function bookDeletes() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes(`/api/books/${queuedBook.id}`) &&
      (init?.method ?? "GET").toUpperCase() === "DELETE",
  );
}

async function confirmDeleteFromMenu() {
  await userEvent.click(screen.getByRole("button", { name: MENU_NAME }));
  await userEvent.click(await screen.findByRole("menuitem", { name: actionCopy.delete }));
  const dialog = await screen.findByRole("alertdialog", { name: deleteConfirm.title });
  const confirm = within(dialog).getByRole("button", { name: deleteConfirm.confirm });
  await waitFor(() => expect(confirm).toBeEnabled());
  await userEvent.click(confirm);
}

function deletionReceipt(bookId: string) {
  return {
    bookId,
    deletedAt: "2026-12-19T10:00:00.000Z",
    purgeAt: "2027-01-18T10:00:00.000Z",
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function queueDeletes() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes(`/api/reading-queue/${queuedBook.id}`) &&
      (init?.method ?? "GET").toUpperCase() === "DELETE",
  );
}

async function startQueueRemovalFromMenu() {
  let release: (response: Response) => void = () => undefined;
  const removal = new Promise<Response>((resolve) => {
    release = resolve;
  });
  respondToQueueRemoval = () => removal;
  renderWithProviders(<BookDetailsActionsMenu book={queuedBook} />);
  const trigger = screen.getByRole("button", { name: MENU_NAME });
  await userEvent.click(trigger);
  await userEvent.click(await screen.findByRole("menuitem", { name: actionCopy.removeFromQueue }));
  await waitFor(() => expect(queueDeletes()).toHaveLength(1));
  return { release, trigger };
}

beforeEach(() => {
  respondToBookDelete = () => jsonResponse(deletionReceipt(queuedBook.id));
  respondToQueueRemoval = () => jsonResponse(QUEUE_REMOVAL);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/reading-queue/") && method === "DELETE")
      return Promise.resolve(respondToQueueRemoval());
    if (url.includes("/api/reading-queue")) return Promise.resolve(jsonResponse(EMPTY_QUEUE));
    if (url.includes("/api/books/bulk/delete-preview") && method === "POST") {
      const { bookIds } = JSON.parse(String(init?.body)) as { bookIds: string[] };
      return Promise.resolve(
        jsonResponse({ items: bookIds.map((bookId) => ({ bookId, status: "eligible" })) }),
      );
    }
    if (url.includes(`/api/books/${queuedBook.id}`) && method === "DELETE") {
      return Promise.resolve(respondToBookDelete());
    }
    if (url.includes("/api/profile/settings")) {
      return Promise.resolve(
        new Response(JSON.stringify(defaultUserProfileSettings), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookDetailsActionsMenu focus", () => {
  it("returns focus to the menu trigger when the status change is cancelled", async () => {
    renderWithProviders(<BookDetailsActionsMenu book={makeBookView()} />);

    await userEvent.click(screen.getByRole("button", { name: MENU_NAME }));
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: messages.books.details.reading.intents.editStatus,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: messages.books.actions.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: MENU_NAME })).toHaveFocus());
  });
});

describe("BookDetailsActionsMenu while a queue removal is pending", () => {
  it("marks the trigger busy and disables only the status and queue items while the removal is held", async () => {
    const { trigger } = await startQueueRemovalFromMenu();
    await waitFor(() => expect(trigger).toHaveAttribute("aria-busy", "true"));

    await userEvent.click(trigger);
    const statusItem = await screen.findByRole("menuitem", { name: STATUS_ITEM });
    const removeItem = screen.getByRole("menuitem", { name: actionCopy.removeFromQueue });

    expect(statusItem).toHaveAttribute("aria-disabled", "true");
    expect(removeItem).toHaveAttribute("aria-disabled", "true");
    for (const name of [messages.books.details.edit, actionCopy.addToList, actionCopy.delete]) {
      expect(screen.getByRole("menuitem", { name })).not.toHaveAttribute("aria-disabled");
    }
  });

  it("clears the busy trigger once the removal succeeds", async () => {
    const { release, trigger } = await startQueueRemovalFromMenu();
    await waitFor(() => expect(trigger).toHaveAttribute("aria-busy", "true"));

    await act(async () => {
      release(jsonResponse(QUEUE_REMOVAL));
    });

    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-busy"));
  });

  it("clears the busy trigger and enables the status and queue items again once the removal fails", async () => {
    const { release, trigger } = await startQueueRemovalFromMenu();
    await waitFor(() => expect(trigger).toHaveAttribute("aria-busy", "true"));

    await act(async () => {
      release(jsonResponse({ message: "Internal server error" }, 500));
    });
    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-busy"));
    await userEvent.click(trigger);
    const statusItem = await screen.findByRole("menuitem", { name: STATUS_ITEM });
    const removeItem = screen.getByRole("menuitem", { name: actionCopy.removeFromQueue });

    expect(statusItem).not.toHaveAttribute("aria-disabled");
    expect(removeItem).not.toHaveAttribute("aria-disabled");
  });
});

describe("BookDetailsActionsMenu delete", () => {
  it("leaves for the library once the shown book is deleted", async () => {
    renderWithProviders(<BookDetailsActionsMenu book={queuedBook} />);

    await confirmDeleteFromMenu();

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith("/my-library"));
    expect(bookDeletes()).toHaveLength(1);
  });

  it("stays on the page when another book is shown by the time the delete answers", async () => {
    let release: (response: Response) => void = () => undefined;
    respondToBookDelete = () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    const view = renderWithProviders(<BookDetailsActionsMenu book={queuedBook} />);
    await confirmDeleteFromMenu();
    await waitFor(() => expect(bookDeletes()).toHaveLength(1));

    view.rerender(<BookDetailsActionsMenu book={otherBook} />);
    await act(async () => {
      release(jsonResponse(deletionReceipt(queuedBook.id)));
    });

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(routerReplace).not.toHaveBeenCalled();
  });
});
