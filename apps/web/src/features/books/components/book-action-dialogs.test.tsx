import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { createTranslator } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { PendingBookAction, SingleTarget } from "../model/book-card-actions";

import { useLibraryActions } from "../hooks/use-library-actions";
import { BookActionDialogs } from "./book-action-dialogs";
import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";

const FIRST_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DELETE_PREVIEW_PATH = "/api/books/bulk/delete-preview";
const FIRST_BOOK_PATH = `/api/books/${FIRST_BOOK_ID}`;
const MARK_OWNED_PATH = `/api/books/${FIRST_BOOK_ID}/ownership/mark-owned`;
const QUEUED_BOOK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LISTS_PATH = `/api/books/${FIRST_BOOK_ID}/lists`;
const QUEUE_PATH = "/api/reading-queue";
const QUEUE_REMOVAL_PATH = `/api/reading-queue/${FIRST_BOOK_ID}`;
const CATALOG_TARGET: SingleTarget = {
  bookId: FIRST_BOOK_ID,
  kind: "single",
  origin: { kind: "catalog" },
  title: "Останнє бажання",
};
const FANTASY_LIST = {
  bookCount: 4,
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  isMember: true,
  name: "Фентезі",
};
const REREAD_LIST = {
  bookCount: 2,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  isMember: false,
  name: "Перечитати",
};

const listDialog = messages.books.library.listDialog;
const actionToast = messages.books.details.actions.toast;
const queueAdd = messages.readingQueue.add;
const removeConfirm = messages.readingQueue.remove.confirm;
const deleteConfirm = messages.books.deleteConfirm;
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const fetchMock = vi.fn();
const onClose = vi.fn();

let respondToBookDelete: () => Promise<Response> | Response;
let respondToDeletePreview: () => Promise<Response> | Response;
let respondToQueueRemoval: () => Promise<Response> | Response;
let respondToSetLists: () => Promise<Response> | Response;

async function confirmBookDeletion() {
  const deletion = deferredResponse();
  respondToBookDelete = () => deletion.response;
  const confirm = await openBookDeletion();
  const confirmButton = within(confirm).getByRole("button", { name: deleteConfirm.confirm });
  await waitFor(() => expect(confirmButton).toBeEnabled());
  await userEvent.click(confirmButton);
  await waitFor(() => expect(writePaths()).toEqual([DELETE_PREVIEW_PATH, FIRST_BOOK_PATH]));
  return { confirm, release: deletion.release };
}

async function confirmQueueRemoval() {
  const removal = deferredResponse();
  respondToQueueRemoval = () => removal.response;
  renderWithProviders(
    <LibraryActionDialogs
      pending={{
        settingsLoss: ["priority"],
        target: CATALOG_TARGET,
        type: "queueRemoval",
      }}
    />,
  );
  const confirm = await screen.findByRole("alertdialog", { name: removeConfirm.title });
  await userEvent.click(within(confirm).getByRole("button", { name: removeConfirm.confirm }));
  await waitFor(() => expect(writePaths()).toEqual([QUEUE_REMOVAL_PATH]));
  return { confirm, release: removal.release };
}

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { release, response };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function LibraryActionDialogs({ pending }: { pending: PendingBookAction }) {
  const actions = useLibraryActions();
  return (
    <BookActionDialogs
      actions={actions}
      knownBooks={new Map()}
      onClose={onClose}
      pending={pending}
    />
  );
}

async function markFirstBookOwned() {
  renderWithProviders(
    <LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "ownership" }} />,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: messages.books.ownershipActions.commands.markOwned }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
}

async function openBookDeletion() {
  renderWithProviders(
    <LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "delete" }} />,
  );
  return screen.findByRole("alertdialog", { name: deleteConfirm.title });
}

function queueRemovalView(bookIds: readonly string[]) {
  return {
    ...queueView(bookIds),
    removed: { bookId: FIRST_BOOK_ID, guardVersion: 1, previousPosition: 1 },
  };
}

function queueView(bookIds: readonly string[]) {
  return {
    count: bookIds.length,
    items: bookIds.map((id, index) => ({ book: makeBookView({ id }), position: index + 1 })),
    totalCount: bookIds.length,
    totalPagesCount: bookIds.length === 0 ? 0 : 1,
  };
}

async function removeFantasyFromBookLists() {
  renderWithProviders(<LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "list" }} />);
  await userEvent.click(
    await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
  );
  await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));
}

function removeListLabel(name: string): string {
  return translateFilters("removeOption", { label: name });
}

function writePaths(): string[] {
  return writeRequests().map((request) => request.path);
}

function writeRequests(): { body: unknown; path: string }[] {
  return fetchMock.mock.calls
    .filter(([, init]) => String(init?.method ?? "GET").toUpperCase() !== "GET")
    .map(([input, init]) => ({
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
      path: new URL(String(input), "http://localhost").pathname,
    }));
}

beforeEach(() => {
  respondToBookDelete = () =>
    jsonResponse({
      bookId: FIRST_BOOK_ID,
      deletedAt: "2026-12-19T10:00:00.000Z",
      purgeAt: "2027-01-18T10:00:00.000Z",
    });
  respondToDeletePreview = () =>
    jsonResponse({ items: [{ bookId: FIRST_BOOK_ID, status: "eligible" }] });
  respondToQueueRemoval = () => jsonResponse(queueRemovalView([QUEUED_BOOK_ID]));
  respondToSetLists = () =>
    jsonResponse({ lists: [{ ...FANTASY_LIST, isMember: false }, REREAD_LIST] });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === "/api/profile/settings")
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    if (url.pathname === DELETE_PREVIEW_PATH && method === "POST")
      return Promise.resolve(respondToDeletePreview());
    if (url.pathname === FIRST_BOOK_PATH && method === "DELETE")
      return Promise.resolve(respondToBookDelete());
    if (url.pathname === `/api/books/${FIRST_BOOK_ID}` && method === "GET")
      return Promise.resolve(
        jsonResponse(makeBookDetailsView({ id: FIRST_BOOK_ID, ownershipStatus: "none" })),
      );
    if (url.pathname === MARK_OWNED_PATH && method === "POST")
      return Promise.resolve(
        jsonResponse(makeBookView({ id: FIRST_BOOK_ID, ownershipStatus: "owned" })),
      );
    if (url.pathname === LISTS_PATH && method === "GET")
      return Promise.resolve(jsonResponse({ lists: [FANTASY_LIST, REREAD_LIST] }));
    if (url.pathname === LISTS_PATH && method === "PUT")
      return Promise.resolve(respondToSetLists());
    if (url.pathname === QUEUE_PATH && method === "GET")
      return Promise.resolve(jsonResponse(queueView([QUEUED_BOOK_ID])));
    if (url.pathname === QUEUE_PATH && method === "POST")
      return Promise.resolve(jsonResponse(queueView([QUEUED_BOOK_ID, FIRST_BOOK_ID])));
    if (url.pathname === QUEUE_REMOVAL_PATH && method === "DELETE")
      return Promise.resolve(respondToQueueRemoval());
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookActionDialogs single ownership target", () => {
  it("closes once the ownership command succeeds and changes only that book", async () => {
    await markFirstBookOwned();

    expect(writePaths()).toEqual([MARK_OWNED_PATH]);
  });
});

describe("BookActionDialogs single list target", () => {
  it("closes once the changed lists are saved", async () => {
    await removeFantasyFromBookLists();

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(writeRequests()).toEqual([{ body: { listIds: [], newLists: [] }, path: LISTS_PATH }]);
  });

  it("keeps the dialog open when saving the lists fails", async () => {
    respondToSetLists = () => jsonResponse({ message: "Rejected" }, 400);
    await removeFantasyFromBookLists();

    expect(await screen.findByText(actionToast.error)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: listDialog.title })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes without a write when the changed lists are discarded", async () => {
    renderWithProviders(
      <LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "list" }} />,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
    );
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.discardChanges.confirm }),
    );

    expect(onClose).toHaveBeenCalledOnce();
    expect(writePaths()).toEqual([]);
  });
});

describe("BookActionDialogs single queue target", () => {
  it("closes once the book is added to the queue", async () => {
    renderWithProviders(
      <LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "queue" }} />,
    );
    const submit = await screen.findByRole("button", { name: queueAdd.submit });
    await waitFor(() => expect(submit).toBeEnabled());

    await userEvent.click(submit);

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(writePaths()).toEqual([QUEUE_PATH]);
  });
});

describe("BookActionDialogs queue removal confirm", () => {
  it("stays open, busy and locked while the removal is in flight", async () => {
    const { confirm } = await confirmQueueRemoval();

    expect(confirm).toHaveAttribute("aria-busy", "true");
    for (const button of within(confirm).getAllByRole("button")) expect(button).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("ignores Escape while the removal is in flight", async () => {
    await confirmQueueRemoval();

    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("alertdialog", { name: removeConfirm.title })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes once the removal responds", async () => {
    const { release } = await confirmQueueRemoval();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      release(jsonResponse(queueRemovalView([QUEUED_BOOK_ID])));
    });

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});

describe("BookActionDialogs failed write keeps focus in the dialog", () => {
  it("parks focus on the delete confirm while the delete is held, then returns it to the confirm button after a rejection", async () => {
    const { confirm, release } = await confirmBookDeletion();

    await waitFor(() => expect(confirm).toHaveFocus());

    await act(async () => {
      release(jsonResponse({ message: "Rejected" }, 422));
    });

    await waitFor(() =>
      expect(within(confirm).getByRole("button", { name: deleteConfirm.confirm })).toHaveFocus(),
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("parks focus on the queue removal confirm while the removal is held", async () => {
    const { confirm } = await confirmQueueRemoval();

    await waitFor(() => expect(confirm).toHaveFocus());
  });

  it("returns focus to the queue removal confirm button and keeps the dialog open and unlocked after a 500", async () => {
    const { confirm, release } = await confirmQueueRemoval();
    await waitFor(() => expect(confirm).toHaveFocus());

    await act(async () => {
      release(jsonResponse({ message: "Internal server error" }, 500));
    });

    await waitFor(() =>
      expect(within(confirm).getByRole("button", { name: removeConfirm.confirm })).toHaveFocus(),
    );
    expect(confirm).toBeInTheDocument();
    for (const button of within(confirm).getAllByRole("button")) expect(button).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("BookActionDialogs delete confirm", () => {
  it("marks the delete action busy while the delete is held", async () => {
    const { confirm } = await confirmBookDeletion();

    expect(
      within(confirm).getByRole("button", { name: messages.common.pending.deleting }),
    ).toHaveAttribute("aria-busy", "true");
  });

  it("keeps the delete disabled while the preview fails and enables it once a retry succeeds", async () => {
    respondToDeletePreview = () => jsonResponse({ message: "boom" }, 500);
    const confirm = await openBookDeletion();
    const retry = await within(confirm).findByRole("button", {
      name: messages.common.confirmation.retryPreview,
    });

    expect(within(confirm).getByRole("button", { name: deleteConfirm.confirm })).toBeDisabled();

    respondToDeletePreview = () =>
      jsonResponse({ items: [{ bookId: FIRST_BOOK_ID, status: "eligible" }] });
    await userEvent.click(retry);

    await waitFor(() =>
      expect(within(confirm).getByRole("button", { name: deleteConfirm.confirm })).toBeEnabled(),
    );
    expect(writePaths()).toEqual([DELETE_PREVIEW_PATH, DELETE_PREVIEW_PATH]);
  });

  it("swaps to the blocked view with a way to the loan when the delete answers 409", async () => {
    respondToBookDelete = () =>
      jsonResponse(
        {
          code: "book_delete_blocked",
          details: { reasons: ["active_loan"] },
          message: "Book has an active loan",
        },
        409,
      );
    const confirm = await openBookDeletion();
    const confirmButton = within(confirm).getByRole("button", { name: deleteConfirm.confirm });
    await waitFor(() => expect(confirmButton).toBeEnabled());

    await userEvent.click(confirmButton);

    const blocked = await screen.findByRole("alertdialog", { name: deleteConfirm.blocked.title });
    expect(within(blocked).getByText(deleteConfirm.blocked.activeLoan)).toBeInTheDocument();
    expect(
      within(blocked).queryByRole("button", { name: deleteConfirm.confirm }),
    ).not.toBeInTheDocument();
    expect(
      within(blocked).getByRole("link", { name: deleteConfirm.blocked.viewLoan }),
    ).toHaveAttribute("href", "/loans");
  });

  it("shows the blocked view with a way to the delivery when the preview blocks the book", async () => {
    respondToDeletePreview = () =>
      jsonResponse({
        items: [{ bookId: FIRST_BOOK_ID, reasons: ["active_delivery"], status: "blocked" }],
      });
    renderWithProviders(
      <LibraryActionDialogs pending={{ target: CATALOG_TARGET, type: "delete" }} />,
    );

    const blocked = await screen.findByRole("alertdialog", { name: deleteConfirm.blocked.title });
    expect(
      within(blocked).getByRole("link", { name: deleteConfirm.blocked.viewDelivery }),
    ).toHaveAttribute("href", "/delivery/in-transit");
    expect(
      within(blocked).queryByRole("button", { name: deleteConfirm.confirm }),
    ).not.toBeInTheDocument();
  });

  it("closes the dialog with an unknown outcome when the delete answers 500", async () => {
    const { release } = await confirmBookDeletion();

    await act(async () => {
      release(jsonResponse({ message: "Internal server error" }, 500));
    });

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        messages.common.outcome.unknownTitle,
        expect.objectContaining({ description: messages.common.outcome.unknownDescription }),
      ),
    );
    expect(onClose).toHaveBeenCalled();
  });
});
