import type { ReactNode } from "react";

import { BulkRestoreInputSchema, TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { captureFeedbackSession, clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { createTestQueryClient, renderWithProviders, screen, userEvent } from "@/test-utils";

import type { BulkDeleteReport } from "../model/book-delete";

import { makeBookView } from "../components/book-details.fixtures";
import { useDeletedBooksFeedback } from "./use-deleted-books-feedback";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const feedbackCopy = createTranslator({
  locale: "uk",
  messages,
  namespace: "books.deleteConfirm.feedback",
});
const outcomeCopy = messages.common.outcome;
const recoveryCopy = messages.common.recovery;
const DELETED_AT = "2026-12-19T10:00:00.000Z";
const READERS = {
  first: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001",
  second: "bbbbbbbb-bbbb-4bbb-8bbb-000000000002",
};
const TONES = ["error", "info", "success", "warning"] as const;
const ALREADY_ACTIVE = { code: TRASH_RESTORE_ERROR_CODES.alreadyActive, message: "Active" };

const BULK_RESTORE_PATH = "/api/books/bulk/restore";

const BULK_STATUS = {
  alreadyActive: "already_active",
  networkError: "unknown",
  rejected: "failed",
  restored: "restored",
  serverError: "unknown",
} as const satisfies Record<RestoreReply, string>;

type RestoreReply = "alreadyActive" | "networkError" | "rejected" | "restored" | "serverError";

const RESTORE_REPLY: Record<RestoreReply, (bookId: string) => Promise<Response>> = {
  alreadyActive: () => Promise.resolve(jsonResponse(ALREADY_ACTIVE, 409)),
  networkError: () => Promise.reject(new TypeError("Failed to fetch")),
  rejected: () => Promise.resolve(jsonResponse({ message: "Rejected" }, 422)),
  restored: (bookId) => Promise.resolve(jsonResponse(makeBookView({ id: bookId }))),
  serverError: () => Promise.resolve(jsonResponse({ message: "Boom" }, 500)),
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const reader = { userId: READERS.first };
const restoreReplies = new Map<string, RestoreReply>();

function announceDeleted(replies: readonly RestoreReply[]) {
  const { result } = mountFeedback();
  const report = deletedBatch(replies);
  act(() => result.current.announceBooksDeleted({ report, session: captureFeedbackSession() }));
}

function bookIdAt(index: number): string {
  return `aaaaaaaa-aaaa-4aaa-8aaa-${String(index + 1).padStart(12, "0")}`;
}

function bulkRestoreReply(init: RequestInit | undefined): Promise<Response> {
  const { receipts } = BulkRestoreInputSchema.parse(JSON.parse(String(init?.body)));
  const items = receipts.map(({ bookId }) => ({
    bookId,
    status: BULK_STATUS[restoreReplies.get(bookId) ?? "serverError"],
  }));
  const affected = items.filter(({ status }) => status === "restored").length;
  return Promise.resolve(jsonResponse({ affected, items }));
}

function deletedBatch(replies: readonly RestoreReply[]): BulkDeleteReport {
  const deleted = replies.map((reply, index) => {
    const bookId = bookIdAt(index);
    restoreReplies.set(bookId, reply);
    return { bookId, deletedAt: DELETED_AT };
  });
  return {
    deleted,
    notDeleted: 0,
    reasons: [],
    total: deleted.length,
  };
}

function everyBookRestorable(count: number): RestoreReply[] {
  return Array.from({ length: count }, (): RestoreReply => "restored");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mountFeedback() {
  renderWithProviders(<Toaster />);
  const client = createTestQueryClient();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return renderHook(() => useDeletedBooksFeedback(), { wrapper });
}

async function restoreBatch(replies: readonly RestoreReply[]) {
  announceDeleted(replies);
  const restoreName = feedbackCopy("restoreBooks", { count: replies.length });
  await userEvent.click(await screen.findByRole("button", { name: restoreName }));
}

function restoreRequestPaths(): string[] {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    init?.method === "POST" ? [new URL(String(input), "http://localhost").pathname] : [],
  );
}

beforeEach(() => {
  reader.userId = READERS.first;
  restoreReplies.clear();
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => reader.userId,
    refresh: () => Promise.reject(new Error("no refresh")),
  });
  for (const tone of TONES) vi.spyOn(toast, tone);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname === BULK_RESTORE_PATH) return bulkRestoreReply(init);
    const bookId = [...restoreReplies.keys()].find((id) => pathname === `/api/books/${id}/restore`);
    const reply = bookId === undefined ? undefined : restoreReplies.get(bookId);
    if (init?.method !== "POST" || bookId === undefined || reply === undefined) {
      return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${pathname}`));
    }
    return RESTORE_REPLY[reply](bookId);
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  toast.dismiss();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useDeletedBooksFeedback after a bulk delete", () => {
  it("points to the trash instead of offering a restore when more than 20 books were deleted", async () => {
    announceDeleted(everyBookRestorable(21));

    const trashLink = await screen.findByRole("link", { name: recoveryCopy.openTrash });

    expect(trashLink).toHaveAttribute("href", "/trash?type=book");
    expect(screen.getByText(feedbackCopy("booksDeleted", { count: 21 }))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: feedbackCopy("restoreBooks", { count: 21 }) }),
    ).not.toBeInTheDocument();
  });

  it("offers to restore all of them when exactly 20 books were deleted", async () => {
    announceDeleted(everyBookRestorable(20));

    const restore = await screen.findByRole("button", {
      name: feedbackCopy("restoreBooks", { count: 20 }),
    });

    expect(restore).toHaveTextContent(feedbackCopy("restore"));
    expect(screen.queryByRole("link", { name: recoveryCopy.openTrash })).not.toBeInTheDocument();
  });

  it("shows nothing when another account signed in before the deletion is announced", async () => {
    const { result } = mountFeedback();
    const session = captureFeedbackSession();
    reader.userId = READERS.second;
    clearRecoveryFeedback();

    act(() => result.current.announceBooksDeleted({ report: deletedBatch(["restored"]), session }));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByText(feedbackCopy("booksDeleted", { count: 1 }))).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: feedbackCopy("restoreBooks", { count: 1 }) }),
    ).not.toBeInTheDocument();
  });

  it("shows nothing for a stale bulk delete in which no book was deleted", async () => {
    const { result } = mountFeedback();
    const session = captureFeedbackSession();
    reader.userId = READERS.second;
    clearRecoveryFeedback();
    const report: BulkDeleteReport = {
      deleted: [],
      notDeleted: 2,
      reasons: ["activeLoan"],
      total: 2,
    };

    act(() => result.current.announceBooksDeleted({ report, session }));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByText(feedbackCopy("noneDeleted"))).not.toBeInTheDocument();
  });
});

describe("useDeletedBooksFeedback bulk restore result", () => {
  it("says the books are back when every restore succeeds", async () => {
    await restoreBatch(["restored", "restored", "restored"]);
    const title = feedbackCopy("booksRestored", { count: 3 });

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(toast.success).toHaveBeenLastCalledWith(
      title,
      expect.objectContaining({ description: undefined }),
    );
  });

  it("counts only the restored books and mentions the ones that were already back", async () => {
    await restoreBatch(["restored", "restored", "alreadyActive"]);
    const title = feedbackCopy("booksRestored", { count: 2 });
    const description = feedbackCopy("alreadyRestoredPart", { count: 1 });

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(toast.success).toHaveBeenLastCalledWith(title, expect.objectContaining({ description }));
  });

  it("says every book was already restored when the server finds all of them active", async () => {
    await restoreBatch(["alreadyActive", "alreadyActive"]);
    const title = feedbackCopy("booksAlreadyRestored", { count: 2 });

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(toast.info).toHaveBeenLastCalledWith(title, expect.anything());
  });

  it("admits an unknown outcome when no restore answer could be confirmed", async () => {
    await restoreBatch(["serverError", "networkError"]);

    expect(await screen.findByText(outcomeCopy.unknownTitle)).toBeInTheDocument();
    expect(screen.getByText(outcomeCopy.unknownDescription)).toBeInTheDocument();
    expect(toast.warning).toHaveBeenLastCalledWith(outcomeCopy.unknownTitle, expect.anything());
  });

  it("sends one request for several books and does not retry the unconfirmed ones", async () => {
    await restoreBatch(["serverError", "networkError"]);

    await screen.findByText(outcomeCopy.unknownTitle);

    expect(restoreRequestPaths()).toEqual([BULK_RESTORE_PATH]);
  });

  it("restores a single deleted book through its own endpoint", async () => {
    await restoreBatch(["restored"]);

    expect(
      await screen.findByText(feedbackCopy("booksRestored", { count: 1 })),
    ).toBeInTheDocument();
    expect(restoreRequestPaths()).toEqual([`/api/books/${bookIdAt(0)}/restore`]);
  });

  it("warns with the already restored and unconfirmed books when nothing else happened", async () => {
    await restoreBatch(["serverError", "alreadyActive"]);
    const description = [
      feedbackCopy("alreadyRestoredPart", { count: 1 }),
      feedbackCopy("unconfirmedPart", { count: 1 }),
      feedbackCopy("checkTrash"),
    ].join(" ");

    expect(await screen.findByText(outcomeCopy.unknownTitle)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(toast.warning).toHaveBeenLastCalledWith(
      outcomeCopy.unknownTitle,
      expect.objectContaining({ description }),
    );
  });

  it("reports a partial restore as a warning and lists every kind of leftover", async () => {
    await restoreBatch(["restored", "rejected", "serverError", "alreadyActive"]);
    const title = feedbackCopy("booksRestoredPartial", { restored: 1, total: 4 });
    const description = [
      feedbackCopy("alreadyRestoredPart", { count: 1 }),
      feedbackCopy("notRestoredPart", { count: 1 }),
      feedbackCopy("unconfirmedPart", { count: 1 }),
      feedbackCopy("checkTrash"),
    ].join(" ");

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(toast.warning).toHaveBeenLastCalledWith(title, expect.objectContaining({ description }));
  });

  it("reports a failed restore as an error when every book was refused or already back", async () => {
    await restoreBatch(["rejected", "alreadyActive"]);
    const title = feedbackCopy("booksRestoreFailed");
    const description = [
      feedbackCopy("alreadyRestoredPart", { count: 1 }),
      feedbackCopy("notRestoredPart", { count: 1 }),
      feedbackCopy("checkTrash"),
    ].join(" ");

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(toast.error).toHaveBeenLastCalledWith(title, expect.objectContaining({ description }));
  });

  it("keeps a failed restore a warning while some outcomes are unconfirmed", async () => {
    await restoreBatch(["rejected", "networkError"]);
    const title = feedbackCopy("booksRestoreFailed");
    const description = [
      feedbackCopy("notRestoredPart", { count: 1 }),
      feedbackCopy("unconfirmedPart", { count: 1 }),
      feedbackCopy("checkTrash"),
    ].join(" ");

    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    expect(toast.warning).toHaveBeenLastCalledWith(title, expect.objectContaining({ description }));
    expect(toast.error).not.toHaveBeenCalled();
  });
});
