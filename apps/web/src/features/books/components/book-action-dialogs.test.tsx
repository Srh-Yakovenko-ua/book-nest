import type { OwnershipStatus } from "@app/shared";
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

const BOOK_IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
] as const;
const [FIRST_BOOK_ID] = BOOK_IDS;
const BULK_DELETE_PATH = "/api/books/bulk/delete";
const DELETE_PREVIEW_PATH = "/api/books/bulk/delete-preview";
const FIRST_BOOK_PATH = `/api/books/${FIRST_BOOK_ID}`;
const BULK_OWNERSHIP_PATH = "/api/books/bulk/ownership-status";
const MARK_OWNED_PATH = `/api/books/${FIRST_BOOK_ID}/ownership/mark-owned`;
const KNOWN_OWNERSHIP: ReadonlyMap<string, OwnershipStatus> = new Map(
  BOOK_IDS.map((bookId): [string, OwnershipStatus] => [bookId, "none"]),
);
const QUEUED_BOOK_ID = BOOK_IDS[1];
const LISTS_PATH = `/api/books/${FIRST_BOOK_ID}/lists`;
const QUEUE_PATH = "/api/reading-queue";
const QUEUE_REMOVAL_PATH = `/api/reading-queue/${FIRST_BOOK_ID}`;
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

const dialogText = messages.books.library.ownershipDialog;
const bulkResult = messages.books.library.bulkResult;
const listDialog = messages.books.library.listDialog;
const actionToast = messages.books.details.actions.toast;
const queueAdd = messages.readingQueue.add;
const removeConfirm = messages.readingQueue.remove.confirm;
const deleteConfirm = messages.books.deleteConfirm;
const translateResult = createTranslator({
  locale: "uk",
  messages,
  namespace: "books.library.bulkResult",
});
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const fetchMock = vi.fn();
const onClearSelection = vi.fn();
const onClose = vi.fn();

let respondToBookDelete: () => Promise<Response> | Response;
let respondToBulkDelete: () => Promise<Response> | Response;
let respondToDeletePreview: () => Promise<Response> | Response;
let respondToBulkOwnership: () => Promise<Response> | Response;
let respondToQueueRemoval: () => Promise<Response> | Response;
let respondToSetLists: () => Promise<Response> | Response;

async function applyOwnedToSelection() {
  renderWithProviders(
    <LibraryActionDialogs
      pending={{
        target: { bookIds: BOOK_IDS, kind: "bulk", origin: "library-selection" },
        type: "ownership",
      }}
    />,
  );
  await userEvent.click(screen.getByRole("radio", { name: dialogText.targets.owned }));
  await userEvent.click(screen.getByRole("button", { name: dialogText.confirm }));
}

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
        target: singleTarget({ kind: "catalog" }),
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
      knownOwnership={KNOWN_OWNERSHIP}
      onClearSelection={onClearSelection}
      onClose={onClose}
      pending={pending}
    />
  );
}

async function markFirstBookOwned(origin: SingleTarget["origin"]) {
  renderWithProviders(
    <LibraryActionDialogs
      pending={{
        target: { bookId: FIRST_BOOK_ID, kind: "single", origin, title: "Останнє бажання" },
        type: "ownership",
      }}
    />,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: messages.books.ownershipActions.commands.markOwned }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
}

async function openBookDeletion() {
  renderWithProviders(
    <LibraryActionDialogs
      pending={{ target: singleTarget({ kind: "catalog" }), type: "delete" }}
    />,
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

async function removeFantasyFromBookLists(origin: SingleTarget["origin"]) {
  renderWithProviders(
    <LibraryActionDialogs pending={{ target: singleTarget(origin), type: "list" }} />,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
  );
  await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));
}

function removeListLabel(name: string): string {
  return translateFilters("removeOption", { label: name });
}

function singleTarget(origin: SingleTarget["origin"]): SingleTarget {
  return { bookId: FIRST_BOOK_ID, kind: "single", origin, title: "Останнє бажання" };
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
  respondToBulkDelete = () => jsonResponse({ affected: 0, items: [] });
  respondToDeletePreview = () =>
    jsonResponse({ items: [{ bookId: FIRST_BOOK_ID, status: "eligible" }] });
  respondToBulkOwnership = () => jsonResponse({ affected: BOOK_IDS.length });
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
    if (url.pathname === BULK_DELETE_PATH && method === "POST")
      return Promise.resolve(respondToBulkDelete());
    if (url.pathname === DELETE_PREVIEW_PATH && method === "POST")
      return Promise.resolve(respondToDeletePreview());
    if (url.pathname === FIRST_BOOK_PATH && method === "DELETE")
      return Promise.resolve(respondToBookDelete());
    if (url.pathname === BULK_OWNERSHIP_PATH && method === "PATCH")
      return Promise.resolve(respondToBulkOwnership());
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

describe("BookActionDialogs bulk ownership outcome", () => {
  it("sends one bulk request, confirms every change and clears the selection", async () => {
    await applyOwnedToSelection();

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        translateResult("ownershipChanged", { count: BOOK_IDS.length }),
      ),
    );
    expect(onClearSelection).toHaveBeenCalledOnce();
    expect(writeRequests()).toEqual([
      { body: { bookIds: [...BOOK_IDS], ownershipStatus: "owned" }, path: BULK_OWNERSHIP_PATH },
    ]);
  });

  it("warns about a partial change and keeps the selection", async () => {
    respondToBulkOwnership = () => jsonResponse({ affected: 2 });
    await applyOwnedToSelection();

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        translateResult("partial", { affected: 2, total: 3 }),
      ),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClearSelection).not.toHaveBeenCalled();
  });

  it("tells that nothing changed and keeps the selection", async () => {
    respondToBulkOwnership = () => jsonResponse({ affected: 0 });
    await applyOwnedToSelection();

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(bulkResult.none));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClearSelection).not.toHaveBeenCalled();
  });

  it("reports a rejected change, keeps the dialog open and the selection", async () => {
    respondToBulkOwnership = () => jsonResponse({ message: "Conflict" }, 409);
    await applyOwnedToSelection();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(bulkResult.rejected));
    expect(screen.getByRole("dialog", { name: dialogText.title })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onClearSelection).not.toHaveBeenCalled();
  });
});

describe("BookActionDialogs single ownership target", () => {
  it("clears a one-book selection once the ownership command succeeds", async () => {
    await markFirstBookOwned({ kind: "selection" });

    expect(onClearSelection).toHaveBeenCalledOnce();
    expect(writePaths()).toEqual([MARK_OWNED_PATH]);
  });

  it("leaves the selection alone when the command was opened from a book card", async () => {
    await markFirstBookOwned({ kind: "catalog" });

    expect(onClearSelection).not.toHaveBeenCalled();
    expect(writePaths()).toEqual([MARK_OWNED_PATH]);
  });
});

describe("BookActionDialogs bulk confirm", () => {
  it("sends one request when the confirm is double-clicked", async () => {
    const ownership = deferredResponse();
    respondToBulkOwnership = () => ownership.response;
    renderWithProviders(
      <LibraryActionDialogs
        pending={{
          target: { bookIds: BOOK_IDS, kind: "bulk", origin: "library-selection" },
          type: "ownership",
        }}
      />,
    );
    await userEvent.click(screen.getByRole("radio", { name: dialogText.targets.owned }));
    await userEvent.dblClick(screen.getByRole("button", { name: dialogText.confirm }));
    await waitFor(() => expect(writePaths()).toEqual([BULK_OWNERSHIP_PATH]));

    await act(async () => {
      ownership.release(jsonResponse({ affected: BOOK_IDS.length }));
    });

    await waitFor(() => expect(onClearSelection).toHaveBeenCalledOnce());
    expect(writePaths()).toEqual([BULK_OWNERSHIP_PATH]);
  });
});

describe("BookActionDialogs single list target", () => {
  it("clears a one-book selection once the lists are saved", async () => {
    await removeFantasyFromBookLists({ kind: "selection" });

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onClearSelection).toHaveBeenCalledOnce();
    expect(writeRequests()).toEqual([{ body: { listIds: [], newLists: [] }, path: LISTS_PATH }]);
  });

  it("keeps the selection and the dialog when saving the lists fails", async () => {
    respondToSetLists = () => jsonResponse({ message: "Rejected" }, 400);
    await removeFantasyFromBookLists({ kind: "selection" });

    expect(await screen.findByText(actionToast.error)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: listDialog.title })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onClearSelection).not.toHaveBeenCalled();
  });

  it("keeps the selection when the changed lists are cancelled", async () => {
    renderWithProviders(
      <LibraryActionDialogs
        pending={{ target: singleTarget({ kind: "selection" }), type: "list" }}
      />,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
    );
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.discardChanges.confirm }),
    );

    expect(onClose).toHaveBeenCalledOnce();
    expect(onClearSelection).not.toHaveBeenCalled();
    expect(writePaths()).toEqual([]);
  });

  it("leaves the selection alone when the lists were saved from a book card", async () => {
    await removeFantasyFromBookLists({ kind: "catalog" });

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onClearSelection).not.toHaveBeenCalled();
    expect(writePaths()).toEqual([LISTS_PATH]);
  });
});

describe("BookActionDialogs single queue target", () => {
  async function addFirstBookToQueue(origin: SingleTarget["origin"]) {
    renderWithProviders(
      <LibraryActionDialogs pending={{ target: singleTarget(origin), type: "queue" }} />,
    );
    const submit = await screen.findByRole("button", { name: queueAdd.submit });
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  }

  it("clears a one-book selection once the book is added to the queue", async () => {
    await addFirstBookToQueue({ kind: "selection" });

    expect(onClearSelection).toHaveBeenCalledOnce();
    expect(writePaths()).toEqual([QUEUE_PATH]);
  });

  it("leaves the selection alone when the book was queued from a book card", async () => {
    await addFirstBookToQueue({ kind: "catalog" });

    expect(onClearSelection).not.toHaveBeenCalled();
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
      <LibraryActionDialogs
        pending={{ target: singleTarget({ kind: "catalog" }), type: "delete" }}
      />,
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
