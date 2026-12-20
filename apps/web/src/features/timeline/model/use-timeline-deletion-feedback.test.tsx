import type { ReactNode } from "react";

import { TIMELINE_ERROR_CODES, TRASH_RESTORE_ERROR_CODES } from "@app/shared";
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

import { useTimelineDeletionFeedback } from "./use-timeline-deletion-feedback";

const feedback = messages.timeline.manage.deleteLine.feedback;
const unknownOutcome = messages.common.outcome;
const BOOK_ID = "2e4f6a8c-1b3d-4e5f-9a7b-c9d1e3f5a7b9";
const TIMELINE_ID = "8b9c0d1e-2f3a-4b4c-8d5e-6f7a8b9c0d1e";
const LINE_NAME = "Флешбеки";
const RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  purgeAt: "2027-01-18T10:00:00.000Z",
  timelineId: TIMELINE_ID,
};
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

async function announceAndRestore() {
  const { result } = setup();
  act(() =>
    result.current.announceTimelineDeleted({
      bookId: BOOK_ID,
      name: LINE_NAME,
      outcome: { kind: "deleted" },
      receipt: RECEIPT,
      session: captureFeedbackSession(),
    }),
  );
  const restoreName = feedback.restoreAccessible.replace("{name}", LINE_NAME);
  await userEvent.click(await screen.findByRole("button", { name: restoreName }));
}

function restoreCalls() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
}

function restoreRejectedWith(code: string) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ code, message: "restore rejected" }), {
        headers: { "Content-Type": "application/json" },
        status: 409,
      }),
    ),
  );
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
  return renderHook(() => useTimelineDeletionFeedback(), { wrapper });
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

describe("useTimelineDeletionFeedback restore", () => {
  it("restores exactly the deletion it announced", async () => {
    await announceAndRestore();

    expect(await screen.findByText(feedback.restored)).toBeInTheDocument();
    const [input] = restoreCalls()[0] ?? [];
    const url = new URL(String(input), "http://localhost");
    expect(url.pathname).toBe(`/api/timelines/${TIMELINE_ID}/restore`);
    expect(url.searchParams.get("expectedDeletedAt")).toBe("2026-12-19T10:00:00.000Z");
  });

  it("reports a stale deletion without asking the server again", async () => {
    restoreRejectedWith(TRASH_RESTORE_ERROR_CODES.stale);

    await announceAndRestore();

    expect(await screen.findByText(feedback.stale)).toBeInTheDocument();
    expect(screen.getByText(feedback.checkTrash)).toBeInTheDocument();
    expect(restoreCalls()).toHaveLength(1);
  });

  it("tells the reader the line is already back", async () => {
    restoreRejectedWith(TRASH_RESTORE_ERROR_CODES.alreadyActive);

    await announceAndRestore();

    expect(await screen.findByText(feedback.alreadyRestored)).toBeInTheDocument();
    expect(screen.queryByText(feedback.restoreFailed)).not.toBeInTheDocument();
  });

  it.each([TIMELINE_ERROR_CODES.duplicateName, TRASH_RESTORE_ERROR_CODES.nameConflict])(
    "explains a name conflict reported as %s",
    async (code) => {
      restoreRejectedWith(code);

      await announceAndRestore();

      expect(await screen.findByText(feedback.nameConflict)).toBeInTheDocument();
      expect(screen.getByText(feedback.restoreFailed)).toBeInTheDocument();
    },
  );

  it("admits an unknown outcome when the server fails", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response("boom", { status: 500 })));

    await announceAndRestore();

    expect(await screen.findByText(unknownOutcome.unknownTitle)).toBeInTheDocument();
    expect(screen.queryByText(feedback.restoreFailed)).not.toBeInTheDocument();
  });

  it("shows nothing for a session that ended before the deletion was announced", async () => {
    const { result } = setup();
    const staleSession = captureFeedbackSession();
    clearRecoveryFeedback();

    act(() =>
      result.current.announceTimelineDeleted({
        bookId: BOOK_ID,
        name: LINE_NAME,
        outcome: { kind: "deleted" },
        receipt: RECEIPT,
        session: staleSession,
      }),
    );
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(screen.queryByText(messages.timeline.toast.lineDeleted)).not.toBeInTheDocument();
  });
});
