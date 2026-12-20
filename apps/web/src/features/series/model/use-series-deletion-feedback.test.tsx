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

import { makeSeriesDetailsView } from "./series.fixtures";
import { useSeriesDeletionFeedback } from "./use-series-deletion-feedback";

const feedback = messages.series.deleteFeedback;
const unknownOutcome = messages.common.outcome;
const SERIES_ID = "6c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const SERIES_NAME = "Відьмак";
const RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  purgeAt: "2027-01-18T10:00:00.000Z",
  seriesId: SERIES_ID,
};
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

async function announceAndRestore() {
  const { result } = setup();
  act(() =>
    result.current.announceSeriesDeleted({
      name: SERIES_NAME,
      receipt: RECEIPT,
      session: captureFeedbackSession(),
    }),
  );
  const restoreName = feedback.restoreSeries.replace("{name}", SERIES_NAME);
  await userEvent.click(await screen.findByRole("button", { name: restoreName }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function restoreCalls() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
}

function restoreRejectedWith(code: string) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(jsonResponse({ code, message: "restore rejected" }, 409)),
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
  return renderHook(() => useSeriesDeletionFeedback(), { wrapper });
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(jsonResponse(makeSeriesDetailsView({ id: SERIES_ID, name: SERIES_NAME }))),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useSeriesDeletionFeedback restore", () => {
  it("restores exactly the deletion it announced", async () => {
    await announceAndRestore();

    expect(await screen.findByText(feedback.restored)).toBeInTheDocument();
    const [input] = restoreCalls()[0] ?? [];
    const url = new URL(String(input), "http://localhost");
    expect(url.pathname).toBe(`/api/series/${SERIES_ID}/restore`);
    expect(url.searchParams.get("expectedDeletedAt")).toBe("2026-12-19T10:00:00.000Z");
  });

  it("reports a stale deletion without asking the server again", async () => {
    restoreRejectedWith(TRASH_RESTORE_ERROR_CODES.stale);

    await announceAndRestore();

    expect(await screen.findByText(feedback.stale)).toBeInTheDocument();
    expect(screen.getByText(feedback.checkTrash)).toBeInTheDocument();
    expect(restoreCalls()).toHaveLength(1);
  });

  it("tells the reader the series is already back", async () => {
    restoreRejectedWith(TRASH_RESTORE_ERROR_CODES.alreadyActive);

    await announceAndRestore();

    expect(await screen.findByText(feedback.alreadyRestored)).toBeInTheDocument();
    expect(screen.queryByText(feedback.restoreFailed)).not.toBeInTheDocument();
  });

  it("explains a name conflict with an active series", async () => {
    restoreRejectedWith(TRASH_RESTORE_ERROR_CODES.nameConflict);

    await announceAndRestore();

    expect(await screen.findByText(feedback.nameConflict)).toBeInTheDocument();
    expect(screen.getByText(feedback.restoreFailed)).toBeInTheDocument();
  });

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
      result.current.announceSeriesDeleted({
        name: SERIES_NAME,
        receipt: RECEIPT,
        session: staleSession,
      }),
    );
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(screen.queryByText(feedback.deleted)).not.toBeInTheDocument();
  });
});
