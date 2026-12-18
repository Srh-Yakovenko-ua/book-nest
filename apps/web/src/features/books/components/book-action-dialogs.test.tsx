import type { OwnershipStatus } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { createTranslator } from "next-intl";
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
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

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
const BULK_OWNERSHIP_PATH = "/api/books/bulk/ownership-status";
const MARK_OWNED_PATH = `/api/books/${FIRST_BOOK_ID}/ownership/mark-owned`;
const KNOWN_OWNERSHIP: ReadonlyMap<string, OwnershipStatus> = new Map(
  BOOK_IDS.map((bookId): [string, OwnershipStatus] => [bookId, "none"]),
);

const dialogText = messages.books.library.ownershipDialog;
const bulkResult = messages.books.library.bulkResult;
const translateResult = createTranslator({
  locale: "uk",
  messages,
  namespace: "books.library.bulkResult",
});

const fetchMock = vi.fn();
const onClearSelection = vi.fn();
const onClose = vi.fn();

let respondToBulkOwnership: () => Response;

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
  respondToBulkOwnership = () => jsonResponse({ affected: BOOK_IDS.length });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === "/api/profile/settings")
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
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
