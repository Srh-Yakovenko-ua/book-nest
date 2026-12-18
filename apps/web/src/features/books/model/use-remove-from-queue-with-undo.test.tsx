import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { createTestQueryClient } from "@/test-utils";

import { makeBookView } from "../components/book-details.fixtures";
import { useRemoveFromQueueWithUndo } from "./use-remove-from-queue-with-undo";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const copy = messages.readingQueue;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const KEPT_IDS = ["aaaaaaaa-aaaa-4aaa-8aaa-000000000001", "aaaaaaaa-aaaa-4aaa-8aaa-000000000002"];
const REMOVED_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000003";

let queuedIds: string[] = [];
let returnStatus = 200;
let deleteGate: Promise<void> = Promise.resolve();
let deleteStatus = 200;

function holdDeletes(): () => void {
  let release: () => void = () => undefined;
  deleteGate = new Promise<void>((resolve) => {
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

function lastUndoAction() {
  const options = vi.mocked(toast).mock.lastCall?.[1];
  if (options === undefined || typeof options.action !== "object" || options.action === null) {
    return undefined;
  }
  return options.action as unknown as { label: string; onClick: () => void };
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

function requestsWith(method: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/reading-queue") &&
      (init?.method ?? "GET").toUpperCase() === method,
  );
}

function returnBody(): unknown {
  const [call] = requestsWith("POST");
  return call === undefined ? undefined : JSON.parse(String(call[1]?.body));
}

function setup() {
  const client = createTestQueryClient();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return renderHook(() => useRemoveFromQueueWithUndo(), { wrapper });
}

beforeEach(() => {
  queuedIds = [...KEPT_IDS, REMOVED_ID];
  returnStatus = 200;
  deleteGate = Promise.resolve();
  deleteStatus = 200;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (!url.includes("/api/reading-queue")) {
      return Promise.reject(new Error(`unexpected ${method} ${url}`));
    }
    if (method === "DELETE") {
      return deleteGate.then(() => {
        if (deleteStatus !== 200) {
          return jsonResponse({ message: "Internal server error" }, deleteStatus);
        }
        queuedIds = queuedIds.filter((id) => !url.includes(id));
        return jsonResponse(queueView(queuedIds));
      });
    }
    if (method === "POST") {
      if (returnStatus !== 200) {
        return Promise.resolve(jsonResponse({ message: "Internal server error" }, returnStatus));
      }
      queuedIds = [...queuedIds, REMOVED_ID];
      return Promise.resolve(jsonResponse(queueView(queuedIds)));
    }
    return Promise.resolve(jsonResponse(queueView(queuedIds)));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useRemoveFromQueueWithUndo", () => {
  it("removes a book without priority settings at once and offers to return it", async () => {
    const { result } = setup();

    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(copy.remove.toast, expect.anything()));
    expect(requestsWith("DELETE")).toHaveLength(1);
    expect(String(requestsWith("DELETE")[0]?.[0])).toContain(`/api/reading-queue/${REMOVED_ID}`);
    expect(lastUndoAction()?.label).toBe(copy.remove.returnAction);
    expect(result.current.confirmDialog.open).toBe(false);
  });

  it("sends a request to put the book back when the return action is used", async () => {
    const { result } = setup();

    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(copy.remove.toast, expect.anything()));

    act(() => lastUndoAction()?.onClick());

    await waitFor(() =>
      expect(returnBody()).toMatchObject({ bookId: REMOVED_ID, placement: "specific" }),
    );
  });

  it("asks for confirmation before removing a book with priority settings", async () => {
    const { result } = setup();

    act(() =>
      result.current.request({ book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }) }),
    );

    expect(result.current.confirmDialog.open).toBe(true);
    expect(requestsWith("DELETE")).toHaveLength(0);

    act(() => result.current.confirmDialog.onConfirm());

    await waitFor(() => expect(result.current.confirmDialog.open).toBe(false));
    expect(requestsWith("DELETE")).toHaveLength(1);
  });

  it("keeps the confirmation open and pending while the confirmed removal is in flight", async () => {
    const releaseDelete = holdDeletes();
    const { result } = setup();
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
    const { result } = setup();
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

  it("sends one removal when the same book is removed twice before the first settles", async () => {
    const { result } = setup();

    await act(() =>
      Promise.all([result.current.remove(REMOVED_ID), result.current.remove(REMOVED_ID)]),
    );

    expect(requestsWith("DELETE")).toHaveLength(1);
  });

  it("runs the follow-up action only after the confirmed removal succeeds", async () => {
    const releaseDelete = holdDeletes();
    const onProceed = vi.fn();
    const { result } = setup();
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

  it("keeps the confirmation open and ready to retry without the follow-up action when the removal fails", async () => {
    deleteStatus = 500;
    const onProceed = vi.fn();
    const { result } = setup();
    act(() =>
      result.current.request({
        book: makeBookView({ id: REMOVED_ID, queuePriority: "high" }),
        onProceed,
      }),
    );

    act(() => result.current.confirmDialog.onConfirm());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(copy.remove.error));
    await waitFor(() =>
      expect(result.current.confirmDialog).toMatchObject({ isPending: false, open: true }),
    );
    expect(requestsWith("DELETE")).toHaveLength(1);
    expect(onProceed).not.toHaveBeenCalled();
  });

  it("resolves a direct removal to false when the server answers 500", async () => {
    deleteStatus = 500;
    const { result } = setup();

    const removed = await act(() => result.current.remove(REMOVED_ID));

    expect(removed).toBe(false);
  });

  it("resolves a direct removal to true when the server removes the book", async () => {
    const { result } = setup();

    const removed = await act(() => result.current.remove(REMOVED_ID));

    expect(removed).toBe(true);
  });

  it("keeps a book with priority settings queued when the confirmation is cancelled", () => {
    const { result } = setup();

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
    returnStatus = 500;
    const { result, unmount } = setup();

    act(() => result.current.request({ book: makeBookView({ id: REMOVED_ID }) }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(copy.remove.toast, expect.anything()));
    unmount();

    act(() => lastUndoAction()?.onClick());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(copy.remove.returnError));
  });
});
