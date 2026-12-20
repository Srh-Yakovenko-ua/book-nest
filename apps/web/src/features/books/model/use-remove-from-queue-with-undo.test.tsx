import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { READING_QUEUE_ERROR_CODES } from "@app/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import {
  captureFeedbackSession,
  clearRecoveryFeedback,
  reserveTransientRecovery,
} from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
} from "@/test-utils";

import { readingQueueKeys } from "../api/reading-queue-keys";
import { makeBookView } from "../components/book-details.fixtures";
import { useRemoveFromQueueWithUndo } from "./use-remove-from-queue-with-undo";

const copy = messages.readingQueue.remove;
const outcome = messages.common.outcome;
const UNDO_SLOTS = 6;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const KEPT_IDS = ["aaaaaaaa-aaaa-4aaa-8aaa-000000000001", "aaaaaaaa-aaaa-4aaa-8aaa-000000000002"];
const REMOVED_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000003";
const PLAIN_TARGET = { bookId: REMOVED_ID, settingsLoss: [] };
const USERS = {
  first: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001",
  second: "bbbbbbbb-bbbb-4bbb-8bbb-000000000002",
};

type ReturnReply =
  { code?: string; kind: "error"; status: number } | { kind: "returned"; position: number };

const server: {
  deleteGate: Promise<void>;
  deleteStatus: number;
  queuedIds: string[];
  returnReply: ReturnReply;
} = {
  deleteGate: Promise.resolve(),
  deleteStatus: 200,
  queuedIds: [],
  returnReply: { kind: "returned", position: 3 },
};

const session: { userId: Nullable<string> } = { userId: USERS.first };

function answerDelete(url: string): Promise<Response> {
  return server.deleteGate.then(() => {
    if (server.deleteStatus !== 200) {
      return jsonResponse({ message: "Removal failed" }, server.deleteStatus);
    }
    const removedAt = server.queuedIds.findIndex((id) => url.includes(id));
    server.queuedIds = server.queuedIds.filter((id) => !url.includes(id));
    return jsonResponse({
      ...queueView(server.queuedIds),
      removed: { bookId: REMOVED_ID, guardVersion: 7, previousPosition: removedAt + 1 },
    });
  });
}

function answerReturn(): Promise<Response> {
  const reply = server.returnReply;
  if (reply.kind === "error") {
    return Promise.resolve(
      jsonResponse({ code: reply.code, message: "Return failed" }, reply.status),
    );
  }
  const ids = [...server.queuedIds];
  ids.splice(reply.position - 1, 0, REMOVED_ID);
  return Promise.resolve(jsonResponse(queueView(ids)));
}

function holdDeletes(): () => void {
  let release: () => void = () => undefined;
  server.deleteGate = new Promise<void>((resolve) => {
    release = () => resolve();
  });
  return () => release();
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mountHook(client = createTestQueryClient()) {
  renderWithProviders(<Toaster />);
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return renderHook(() => useRemoveFromQueueWithUndo(), { wrapper });
}

function queueView(ids: readonly string[]) {
  const items = ids.map((id, index) => ({
    book: makeBookView({ id, isInReadingQueue: true }),
    position: index + 1,
  }));
  return {
    count: items.length,
    items,
    totalCount: items.length,
    totalPagesCount: items.length === 0 ? 0 : 1,
  };
}

async function removeAndReturn() {
  const { result } = mountHook();
  act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
  await userEvent.click(await screen.findByRole("button", { name: copy.returnAction }));
}

function requestsWith(method: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/reading-queue") &&
      (init?.method ?? "GET").toUpperCase() === method,
  );
}

function returnBodies(): unknown[] {
  return requestsWith("POST").map(([, init]) => JSON.parse(String(init?.body)));
}

beforeEach(() => {
  server.queuedIds = [...KEPT_IDS, REMOVED_ID];
  server.deleteGate = Promise.resolve();
  server.deleteStatus = 200;
  server.returnReply = { kind: "returned", position: 3 };
  session.userId = USERS.first;
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => session.userId,
    onRefreshFailed: () => undefined,
    refresh: () => Promise.reject(new Error("no refresh")),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (!url.includes("/api/reading-queue")) {
      return Promise.reject(new Error(`unexpected ${method} ${url}`));
    }
    if (method === "DELETE") return answerDelete(url);
    if (method === "POST") return answerReturn();
    return Promise.resolve(jsonResponse(queueView(server.queuedIds)));
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  toast.dismiss();
  vi.unstubAllGlobals();
});

describe("useRemoveFromQueueWithUndo", () => {
  it("removes a book without priority settings at once and offers to return it", async () => {
    const { result } = mountHook();

    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));

    expect(await screen.findByText(copy.toast)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.returnAction })).toBeInTheDocument();
    expect(requestsWith("DELETE")).toHaveLength(1);
    expect(String(requestsWith("DELETE")[0]?.[0])).toContain(`/api/reading-queue/${REMOVED_ID}`);
  });

  it("puts the book back at its previous position with the removal guard version", async () => {
    await removeAndReturn();

    await waitFor(() =>
      expect(returnBodies()).toEqual([
        { bookId: REMOVED_ID, expectedGuardVersion: 7, placement: "specific", position: 3 },
      ]),
    );
  });

  it("confirms the return without a position note when the book lands where it was", async () => {
    await removeAndReturn();

    expect(await screen.findByText(copy.returnedTitle)).toBeInTheDocument();
    expect(screen.queryByText(/Попередня позиція/)).not.toBeInTheDocument();
  });

  it("names the new position and the previous one when the queue moved meanwhile", async () => {
    server.returnReply = { kind: "returned", position: 1 };

    await removeAndReturn();

    expect(await screen.findByText("Книгу повернуто до черги на позицію 1")).toBeInTheDocument();
    expect(screen.getByText("Попередня позиція 3: черга відтоді змінилася.")).toBeInTheDocument();
  });

  it("tells the reader the book is already queued when someone queued it again", async () => {
    server.returnReply = {
      code: READING_QUEUE_ERROR_CODES.ALREADY_QUEUED,
      kind: "error",
      status: 409,
    };

    await removeAndReturn();

    expect(await screen.findByText(copy.alreadyQueuedUnknown)).toBeInTheDocument();
  });

  it("explains that read and abandoned books cannot return to the queue", async () => {
    server.returnReply = {
      code: READING_QUEUE_ERROR_CODES.CLOSED_STATUS,
      kind: "error",
      status: 409,
    };

    await removeAndReturn();

    expect(await screen.findByText(copy.returnClosed)).toBeInTheDocument();
  });

  it("warns about a stale return once and does not retry it", async () => {
    server.returnReply = {
      code: READING_QUEUE_ERROR_CODES.RETURN_STALE,
      kind: "error",
      status: 409,
    };

    await removeAndReturn();

    expect(await screen.findByText(copy.returnStale)).toBeInTheDocument();
    expect(screen.getByText(copy.returnStaleHint)).toBeInTheDocument();
    expect(requestsWith("POST")).toHaveLength(1);
  });

  it("reports an unknown outcome and refreshes the queue when the removal answers 500", async () => {
    server.deleteStatus = 500;
    const client = createTestQueryClient();
    client.setQueryDefaults(readingQueueKeys.queue(), { gcTime: Number.POSITIVE_INFINITY });
    client.setQueryData(readingQueueKeys.queue(), queueView(server.queuedIds));
    const { result } = mountHook(client);

    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));

    expect(await screen.findByText(outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.returnAction })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(client.getQueryState(readingQueueKeys.queue())?.isInvalidated).toBe(true),
    );
  });

  it("still offers the return when the hook unmounts before the removal answers", async () => {
    const releaseDelete = holdDeletes();
    const { result, unmount } = mountHook();
    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));

    unmount();
    releaseDelete();

    expect(await screen.findByText(copy.toast)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.returnAction })).toBeInTheDocument();
  });

  it("drops the return action when another account signs in before it is used", async () => {
    const { result } = mountHook();
    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
    const returnButton = await screen.findByRole("button", { name: copy.returnAction });

    session.userId = USERS.second;
    await userEvent.click(returnButton);

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: copy.returnAction })).not.toBeInTheDocument(),
    );
    expect(requestsWith("POST")).toHaveLength(0);
  });

  it("sends one removal when the same book is removed twice before the first settles", async () => {
    const { result } = mountHook();

    await act(() =>
      Promise.all([result.current.remove(PLAIN_TARGET), result.current.remove(PLAIN_TARGET)]),
    );

    expect(requestsWith("DELETE")).toHaveLength(1);
  });

  it("asks for confirmation and lists every setting a prioritised book would lose", () => {
    const { result } = mountHook();

    act(() =>
      result.current.request({
        book: makeBookView({
          id: REMOVED_ID,
          queuePriority: "high",
          queuePriorityReasonCustomText: "Для клубу",
          queuePriorityTargetDate: "2026-12-31",
        }),
      }),
    );

    expect(result.current.confirmDialog).toMatchObject({
      loss: ["priority", "reason", "date"],
      open: true,
    });
    expect(requestsWith("DELETE")).toHaveLength(0);
  });

  it("removes a prioritised book after confirmation without offering a return", async () => {
    const { result } = mountHook();
    act(() =>
      result.current.request({ book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }) }),
    );

    act(() => result.current.confirmDialog.onConfirm());

    expect(await screen.findByText(copy.toast)).toBeInTheDocument();
    expect(result.current.confirmDialog.open).toBe(false);
    expect(requestsWith("DELETE")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: copy.returnAction })).not.toBeInTheDocument();
  });

  it("keeps the confirmation open and pending while the confirmed removal is in flight", async () => {
    const releaseDelete = holdDeletes();
    const { result } = mountHook();
    act(() =>
      result.current.request({ book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }) }),
    );

    act(() => result.current.confirmDialog.onConfirm());
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));

    expect(result.current.confirmDialog).toMatchObject({ isPending: true, open: true });
    releaseDelete();
    await waitFor(() => expect(result.current.confirmDialog.open).toBe(false));
  });

  it("sends one removal when the confirmation is confirmed twice", async () => {
    const { result } = mountHook();
    act(() =>
      result.current.request({ book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }) }),
    );

    act(() => {
      result.current.confirmDialog.onConfirm();
      result.current.confirmDialog.onConfirm();
    });

    await waitFor(() => expect(result.current.confirmDialog.open).toBe(false));
    expect(requestsWith("DELETE")).toHaveLength(1);
  });

  it("runs the follow-up action only after the confirmed removal succeeds", async () => {
    const releaseDelete = holdDeletes();
    const onProceed = vi.fn();
    const { result } = mountHook();
    act(() =>
      result.current.request({
        book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }),
        onProceed,
      }),
    );

    act(() => result.current.confirmDialog.onConfirm());
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));

    expect(onProceed).not.toHaveBeenCalled();
    releaseDelete();
    await waitFor(() => expect(onProceed).toHaveBeenCalledOnce());
  });

  it("keeps the confirmation open and ready to retry when the server rejects the removal", async () => {
    server.deleteStatus = 422;
    const onProceed = vi.fn();
    const { result } = mountHook();
    act(() =>
      result.current.request({
        book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }),
        onProceed,
      }),
    );

    act(() => result.current.confirmDialog.onConfirm());

    expect(await screen.findByText(copy.error)).toBeInTheDocument();
    await waitFor(() =>
      expect(result.current.confirmDialog).toMatchObject({ isPending: false, open: true }),
    );
    expect(requestsWith("DELETE")).toHaveLength(1);
    expect(onProceed).not.toHaveBeenCalled();
  });

  it("resolves a direct removal to false when the server answers 500", async () => {
    server.deleteStatus = 500;
    const { result } = mountHook();

    const removed = await act(() => result.current.remove(PLAIN_TARGET));

    expect(removed).toBe(false);
  });

  it("resolves a direct removal to true when the server removes the book", async () => {
    const { result } = mountHook();

    const removed = await act(() => result.current.remove(PLAIN_TARGET));

    expect(removed).toBe(true);
  });

  it("keeps a book with priority settings queued when the confirmation is cancelled", () => {
    const { result } = mountHook();

    act(() =>
      result.current.request({
        book: makeBookView({ id: REMOVED_ID, queuePriorityReasonCustomText: "Для клубу" }),
      }),
    );
    act(() => result.current.confirmDialog.onCancel());

    expect(result.current.confirmDialog.open).toBe(false);
    expect(requestsWith("DELETE")).toHaveLength(0);
  });

  it("reports a failed return when the action is used after the hook unmounted", async () => {
    server.returnReply = { kind: "error", status: 422 };
    const { result, unmount } = mountHook();
    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
    const returnButton = await screen.findByRole("button", { name: copy.returnAction });

    unmount();
    await userEvent.click(returnButton);

    expect(await screen.findByText(copy.returnError)).toBeInTheDocument();
  });

  it("sends no removal and says too many actions are waiting for undo when every undo slot is held", async () => {
    const feedbackSession = captureFeedbackSession();
    for (let slot = 0; slot < UNDO_SLOTS; slot += 1) reserveTransientRecovery(feedbackSession);
    const { result } = mountHook();

    const removed = await act(() => result.current.remove(PLAIN_TARGET));

    expect(removed).toBe(false);
    expect(await screen.findByText(messages.common.recovery.capacityReached)).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveAttribute("data-type", "warning");
    expect(requestsWith("DELETE")).toHaveLength(0);
  });

  it("shows neither the removal toast nor the return action when another account signs in while the removal is pending", async () => {
    const releaseDelete = holdDeletes();
    const { result } = mountHook();
    let removal: Promise<boolean> = Promise.resolve(false);
    act(() => {
      removal = result.current.remove(PLAIN_TARGET);
    });
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));

    session.userId = USERS.second;
    clearRecoveryFeedback();
    releaseDelete();
    await act(() => removal);
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByText(copy.toast)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.returnAction })).not.toBeInTheDocument();
  });
});
