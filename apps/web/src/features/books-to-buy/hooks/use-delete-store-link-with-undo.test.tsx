import type { ReactNode } from "react";

import { STORE_LINK_ERROR_CODES } from "@app/shared";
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

import { makeStoreLink } from "../model/books-to-buy.fixtures";
import { useDeleteStoreLinkWithUndo } from "./use-delete-store-link-with-undo";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINK_ID = "cccccccc-cccc-4ccc-8ccc-000000000001";
const RECEIPT_PAYLOAD = {
  currency: "UAH",
  price: 320,
  storeName: "Readeat",
  url: "https://readeat.com/last-wish",
} as const;
const UNDO_NAME = "Скасувати видалення посилання «Yakaboo»";
const UNDO_SLOTS = 6;

const copy = messages.booksToBuy.storeLinks;
const outcome = messages.common.outcome;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

type AddReply =
  | { code?: string; kind: "error"; status: number }
  | { kind: "added"; outcome: "already_present" | "created" };

const server: { addReply: AddReply; deleteGate: Promise<void>; deleteStatus: number } = {
  addReply: { kind: "added", outcome: "created" },
  deleteGate: Promise.resolve(),
  deleteStatus: 200,
};

function answerAdd(): Promise<Response> {
  const reply = server.addReply;
  if (reply.kind === "error") {
    return Promise.resolve(
      jsonResponse({ code: reply.code, message: "Return failed" }, reply.status),
    );
  }
  return Promise.resolve(
    jsonResponse(
      {
        ...makeStoreLink({ bookId: BOOK_ID, ...RECEIPT_PAYLOAD }),
        id: "cccccccc-cccc-4ccc-8ccc-000000000002",
        outcome: reply.outcome,
      },
      201,
    ),
  );
}

function answerDelete(): Promise<Response> {
  return server.deleteGate.then(() =>
    server.deleteStatus === 200
      ? jsonResponse({ bookId: BOOK_ID, generation: 4, linkId: LINK_ID, payload: RECEIPT_PAYLOAD })
      : jsonResponse({ message: "Delete failed" }, server.deleteStatus),
  );
}

async function deleteAndUndo() {
  const { result } = mountHook();
  act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: LINK_ID })));
  await userEvent.click(await screen.findByRole("button", { name: UNDO_NAME }));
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

function mountHook() {
  renderWithProviders(<Toaster />);
  const client = createTestQueryClient();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return renderHook(() => useDeleteStoreLinkWithUndo(BOOK_ID), { wrapper });
}

function requestsWith(method: string) {
  return fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") === method);
}

beforeEach(() => {
  server.addReply = { kind: "added", outcome: "created" };
  server.deleteGate = Promise.resolve();
  server.deleteStatus = 200;
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "bbbbbbbb-bbbb-4bbb-8bbb-000000000001",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.reject(new Error("no refresh")),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    if (!String(input).includes(`/api/books/${BOOK_ID}/store-links`)) {
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    }
    if (init?.method === "DELETE") return answerDelete();
    if (init?.method === "POST") return answerAdd();
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  toast.dismiss();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useDeleteStoreLinkWithUndo", () => {
  it("confirms the delete with an undo action when the hook unmounts before the server answers", async () => {
    const releaseDelete = holdDeletes();
    const { result, unmount } = mountHook();

    act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: LINK_ID })));
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));
    unmount();
    releaseDelete();

    expect(await screen.findByText("Посилання «Yakaboo» видалено")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: UNDO_NAME })).toHaveTextContent(copy.undo);
    expect(String(requestsWith("DELETE")[0]?.[0])).toContain(
      `/api/books/${BOOK_ID}/store-links/${LINK_ID}`,
    );
  });

  it("sends a single DELETE when the same link is deleted twice before the server answers", async () => {
    const releaseDelete = holdDeletes();
    const { result } = mountHook();
    const link = makeStoreLink({ bookId: BOOK_ID, id: LINK_ID });

    act(() => {
      result.current.deleteWithUndo(link);
      result.current.deleteWithUndo(link);
    });
    await waitFor(() => expect(requestsWith("DELETE")).toHaveLength(1));
    releaseDelete();

    expect(await screen.findByText("Посилання «Yakaboo» видалено")).toBeInTheDocument();
    expect(requestsWith("DELETE")).toHaveLength(1);
  });

  it("re-creates the deleted link from the receipt payload and its generation", async () => {
    await deleteAndUndo();

    await waitFor(() => expect(requestsWith("POST")).toHaveLength(1));
    const [url, init] = requestsWith("POST")[0] ?? [];
    expect(String(url)).toContain(`/api/books/${BOOK_ID}/store-links`);
    expect(JSON.parse(String(init?.body))).toEqual({
      currency: "UAH",
      expectedGeneration: 4,
      price: 320,
      storeName: "Readeat",
      url: "https://readeat.com/last-wish",
    });
  });

  it("confirms the link came back when the server created it again", async () => {
    await deleteAndUndo();

    expect(await screen.findByText(copy.restored)).toBeInTheDocument();
  });

  it("says the link is already there when the server found it present", async () => {
    server.addReply = { kind: "added", outcome: "already_present" };

    await deleteAndUndo();

    expect(await screen.findByText(copy.alreadyPresent)).toBeInTheDocument();
  });

  it("warns that the links changed meanwhile and does not overwrite them", async () => {
    server.addReply = { code: STORE_LINK_ERROR_CODES.RETURN_STALE, kind: "error", status: 409 };

    await deleteAndUndo();

    expect(await screen.findByText(copy.restoreStale)).toBeInTheDocument();
    expect(screen.getByText(copy.restoreStaleHint)).toBeInTheDocument();
    expect(requestsWith("POST")).toHaveLength(1);
  });

  it("explains a failed return when the same URL was added again", async () => {
    server.addReply = { code: STORE_LINK_ERROR_CODES.DUPLICATE_URL, kind: "error", status: 409 };

    await deleteAndUndo();

    expect(await screen.findByText(copy.undoError)).toBeInTheDocument();
    expect(screen.getByText(copy.restoreDuplicate)).toBeInTheDocument();
    expect(requestsWith("POST")).toHaveLength(1);
  });

  it("explains a failed return when the book already holds the most links allowed", async () => {
    server.addReply = {
      code: STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED,
      kind: "error",
      status: 409,
    };

    await deleteAndUndo();

    expect(await screen.findByText(copy.undoError)).toBeInTheDocument();
    expect(screen.getByText("Досягнуто ліміт у 20 посилань на книгу.")).toBeInTheDocument();
    expect(requestsWith("POST")).toHaveLength(1);
  });

  it("reports an unknown outcome when the return answers 500", async () => {
    server.addReply = { kind: "error", status: 500 };

    await deleteAndUndo();

    expect(await screen.findByText(outcome.unknownTitle)).toBeInTheDocument();
  });

  it("reports an unknown outcome without an undo when the delete answers 500", async () => {
    server.deleteStatus = 500;
    const { result } = mountHook();

    act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: LINK_ID })));

    expect(await screen.findByText(outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: UNDO_NAME })).not.toBeInTheDocument();
  });

  it("reports a failed delete when the server rejects it", async () => {
    server.deleteStatus = 404;
    const { result } = mountHook();

    act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: LINK_ID })));

    expect(await screen.findByText(copy.deleteError)).toBeInTheDocument();
  });

  it("sends no DELETE and says too many actions are waiting for undo when every undo slot is held", async () => {
    const session = captureFeedbackSession();
    for (let slot = 0; slot < UNDO_SLOTS; slot += 1) reserveTransientRecovery(session);
    const { result } = mountHook();

    act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: LINK_ID })));

    expect(await screen.findByText(messages.common.recovery.capacityReached)).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveAttribute("data-type", "warning");
    expect(requestsWith("DELETE")).toHaveLength(0);
  });
});
