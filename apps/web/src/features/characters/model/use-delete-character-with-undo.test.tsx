import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
} from "@/test-utils";

import { makeCharacterDetails, makeDeletionResult } from "./characters.fixtures";
import { useDeleteCharacterWithUndo } from "./use-delete-character-with-undo";

const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";
const DELETED_AT = "2026-07-23T10:00:00.000Z";
const copy = messages.characters.toast;
const feedback = messages.characters.delete.feedback;
const restoreName = "Відновити персонажа «Цирі»";
const fetchMock = vi.fn();

function deleteRequest(onDeleted: () => void = vi.fn()) {
  return {
    characterId: CHARACTER_ID,
    expectedImpact: "impact-7",
    name: "Цирі",
    onDeleted,
  };
}

function isRestore(input: unknown): boolean {
  return requestUrl(input).pathname === `/api/characters/${CHARACTER_ID}/restore`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function replyToRestore(response: () => Response) {
  fetchMock.mockImplementation((input: RequestInfo | URL) =>
    Promise.resolve(
      isRestore(input) ? response() : jsonResponse(makeDeletionResult({ deletedAt: DELETED_AT })),
    ),
  );
}

function requestUrl(input: unknown): URL {
  return new URL(String(input), "http://localhost");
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
  return renderHook(() => useDeleteCharacterWithUndo(), { wrapper });
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  replyToRestore(() => jsonResponse(makeCharacterDetails({ id: CHARACTER_ID })));
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useDeleteCharacterWithUndo", () => {
  it("soft-deletes the character with the consented impact and confirms it with an undoable toast", async () => {
    const { result } = setup();

    await act(() => result.current.deleteWithUndo(deleteRequest()));

    const [input, init] = fetchMock.mock.calls[0] ?? [];
    expect(init).toEqual(expect.objectContaining({ method: "DELETE" }));
    expect(requestUrl(input).pathname).toBe(`/api/characters/${CHARACTER_ID}`);
    expect(requestUrl(input).searchParams.get("confirm")).toBe("true");
    expect(requestUrl(input).searchParams.get("expectedImpact")).toBe("impact-7");
    expect(await screen.findByText(copy.deleted)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: restoreName })).toHaveTextContent(feedback.restore);
  });

  it("runs the passed callback once the delete succeeds", async () => {
    const onDeleted = vi.fn();
    const { result } = setup();

    await act(() => result.current.deleteWithUndo(deleteRequest(onDeleted)));

    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("neither reports nor announces a deletion the server rejected", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse({ code: "character_not_found", message: "gone" }, 404)),
    );
    const onDeleted = vi.fn();
    const { result } = setup();

    await act(() =>
      expect(result.current.deleteWithUndo(deleteRequest(onDeleted))).rejects.toThrow(),
    );

    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.deleted)).not.toBeInTheDocument();
  });

  it("neither runs the callback nor announces the deletion when the reader signs out while the delete is pending", async () => {
    let releaseDelete: (response: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          releaseDelete = resolve;
        }),
    );
    const onDeleted = vi.fn();
    const { result } = setup();
    let deletion: Promise<void> = Promise.resolve();
    act(() => {
      deletion = result.current.deleteWithUndo(deleteRequest(onDeleted));
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());

    clearRecoveryFeedback();
    releaseDelete(jsonResponse(makeDeletionResult({ deletedAt: DELETED_AT })));
    await act(() => deletion);
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.deleted)).not.toBeInTheDocument();
  });

  it("restores exactly the deletion the toast announced", async () => {
    const { result } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));

    await userEvent.click(await screen.findByRole("button", { name: restoreName }));

    expect(await screen.findByText(copy.restored)).toBeInTheDocument();
    const restoreCall = fetchMock.mock.calls.find(([input]) => isRestore(input));
    expect(restoreCall?.[1]).toEqual(expect.objectContaining({ method: "POST" }));
    expect(requestUrl(restoreCall?.[0]).searchParams.get("expectedDeletedAt")).toBe(DELETED_AT);
  });

  it("confirms the restore when the undo is used after the hook unmounted", async () => {
    const { result, unmount } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));
    const restoreButton = await screen.findByRole("button", { name: restoreName });
    unmount();

    await userEvent.click(restoreButton);

    expect(await screen.findByText(copy.restored)).toBeInTheDocument();
  });

  it("points to the trash when the deletion can no longer be undone here", async () => {
    replyToRestore(() =>
      jsonResponse({ code: TRASH_RESTORE_ERROR_CODES.stale, message: "stale" }, 409),
    );
    const { result } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));

    await userEvent.click(await screen.findByRole("button", { name: restoreName }));

    expect(await screen.findByText(feedback.stale)).toBeInTheDocument();
    expect(screen.getByText(feedback.checkTrash)).toBeInTheDocument();
  });

  it("says the character is already back when it was restored elsewhere", async () => {
    replyToRestore(() =>
      jsonResponse({ code: TRASH_RESTORE_ERROR_CODES.alreadyActive, message: "active" }, 409),
    );
    const { result } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));

    await userEvent.click(await screen.findByRole("button", { name: restoreName }));

    expect(await screen.findByText(feedback.alreadyRestored)).toBeInTheDocument();
  });

  it("reports a failed restore when the undo is used after the hook unmounted", async () => {
    replyToRestore(() =>
      jsonResponse({ code: TRASH_RESTORE_ERROR_CODES.unavailable, message: "no" }, 422),
    );
    const { result, unmount } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));
    const restoreButton = await screen.findByRole("button", { name: restoreName });
    unmount();

    await userEvent.click(restoreButton);

    expect(await screen.findByText(copy.restoreError)).toBeInTheDocument();
  });

  it("admits an unknown outcome when the restore fails on the server", async () => {
    replyToRestore(() => jsonResponse({ message: "Internal server error" }, 500));
    const { result } = setup();
    await act(() => result.current.deleteWithUndo(deleteRequest()));

    await userEvent.click(await screen.findByRole("button", { name: restoreName }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
  });
});
