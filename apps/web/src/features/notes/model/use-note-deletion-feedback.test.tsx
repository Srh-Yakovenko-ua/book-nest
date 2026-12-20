import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { captureFeedbackSession, clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { createTestQueryClient, renderWithProviders, screen, userEvent } from "@/test-utils";

import { makeBookNote } from "./notes.fixtures";
import { useNoteDeletionFeedback } from "./use-note-deletion-feedback";

const feedback = messages.notes.deleteFeedback;
const RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  noteId: "note-1",
  purgeAt: "2027-01-18T10:00:00.000Z",
};
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

async function announceAndRestore() {
  const { result } = setup();
  act(() =>
    result.current.announceNoteDeleted({
      note: makeBookNote(),
      receipt: RECEIPT,
      session: captureFeedbackSession(),
    }),
  );
  await userEvent.click(await screen.findByRole("button", { name: feedback.restoreNote }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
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
  renderWithProviders(<Toaster />);
  return renderHook(() => useNoteDeletionFeedback(), { wrapper });
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useNoteDeletionFeedback", () => {
  it("confirms the deletion with a title only and a restore action", async () => {
    const { result } = setup();

    act(() =>
      result.current.announceNoteDeleted({
        note: makeBookNote(),
        receipt: RECEIPT,
        session: captureFeedbackSession(),
      }),
    );

    expect(await screen.findByText(messages.notes.toast.deleted)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: feedback.restoreNote })).toHaveTextContent(
      feedback.restore,
    );
    expect(screen.queryByText(feedback.inTrash)).not.toBeInTheDocument();
  });

  it("shows nothing for a session that ended before the deletion was announced", async () => {
    const { result } = setup();
    const staleSession = captureFeedbackSession();
    clearRecoveryFeedback();

    act(() =>
      result.current.announceNoteDeleted({
        note: makeBookNote(),
        receipt: RECEIPT,
        session: staleSession,
      }),
    );
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(screen.queryByText(messages.notes.toast.deleted)).not.toBeInTheDocument();
  });

  it("restores exactly the deletion it announced", async () => {
    await announceAndRestore();

    expect(await screen.findByText(feedback.restored)).toBeInTheDocument();
    const [input, init] = fetchMock.mock.calls[0] ?? [];
    const url = new URL(String(input), "http://localhost");
    expect(init?.method).toBe("POST");
    expect(url.pathname).toBe("/api/notes/note-1/restore");
    expect(url.searchParams.get("expectedDeletedAt")).toBe(RECEIPT.deletedAt);
  });

  it("asks to restore the parent first when it is still in the trash", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse({ code: TRASH_RESTORE_ERROR_CODES.parentInactive, message: "parent" }, 409),
      ),
    );

    await announceAndRestore();

    expect(await screen.findByText(feedback.restoreFailed)).toBeInTheDocument();
    expect(screen.getByText(feedback.parentInactive)).toBeInTheDocument();
  });
});
