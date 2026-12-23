import type { ReactNode } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/http-client";
import messages from "@/messages/uk.json";

import { useSubmissionOutcome } from "./use-submission-outcome";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const LOST_ANSWER = new TypeError("Failed to fetch");

function lostWrite(): Promise<never> {
  return Promise.reject(LOST_ANSWER);
}

function renderOutcome({ queryClient = new QueryClient() } = {}) {
  return renderHook(() => useSubmissionOutcome(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="uk" messages={messages}>
          {children}
        </NextIntlClientProvider>
      </QueryClientProvider>
    ),
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("useSubmissionOutcome", () => {
  it("reports a refusal without checking anything", async () => {
    const onRejected = vi.fn();
    const verify = vi.fn(() => Promise.resolve(true));
    const refusal = new ApiError(400, "Bad request");
    const { result } = renderOutcome();

    await act(() =>
      result.current.submit({
        onRejected,
        onSaved: vi.fn(),
        refreshVerified: null,
        verify,
        write: () => Promise.reject(refusal),
      }),
    );

    expect(onRejected).toHaveBeenCalledExactlyOnceWith({ error: refusal, isMounted: true });
    expect(verify).not.toHaveBeenCalled();
    expect(result.current.notice).toBeNull();
  });

  it("sends one request when submitted twice in the same tick", async () => {
    const onSaved = vi.fn();
    const write = vi.fn(() => Promise.resolve("saved"));
    const { result } = renderOutcome();
    const submission = { onRejected: vi.fn(), onSaved, refreshVerified: null, verify: null, write };

    await act(() =>
      Promise.all([result.current.submit(submission), result.current.submit(submission)]),
    );

    expect(write).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith({
      hasLaterInput: false,
      isMounted: true,
      result: "saved",
    });
    expect(result.current.isBusy).toBe(false);
  });

  it("tells what was typed during a normal save from what was sent", async () => {
    const onSaved = vi.fn();
    let input = "sent";
    const { result } = renderOutcome();

    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved,
        readInput: () => input,
        refreshVerified: null,
        verify: null,
        write: () => {
          input = "typed later";
          return Promise.resolve();
        },
      }),
    );

    expect(onSaved).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ hasLaterInput: true, isMounted: true }),
    );
  });

  it("settles as saved when the lost answer turns out to be a saved change", async () => {
    const onSaved = vi.fn();
    const write = vi.fn(lostWrite);
    const { result } = renderOutcome();

    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved,
        refreshVerified: null,
        verify: () => Promise.resolve(true),
        write,
      }),
    );

    expect(onSaved).toHaveBeenCalledExactlyOnceWith({ hasLaterInput: false, isMounted: true });
    expect(write).toHaveBeenCalledOnce();
    expect(result.current.notice).toBeNull();
  });

  it("tells a change found by a later check from what was typed after it", async () => {
    let text = "sent";
    const onSaved = vi.fn();
    const verify = vi.fn<() => Promise<boolean>>().mockRejectedValueOnce(LOST_ANSWER);
    const { result } = renderOutcome();
    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved,
        readInput: () => ({ text }),
        refreshVerified: null,
        verify,
        write: lostWrite,
      }),
    );
    const { notice } = result.current;
    if (notice?.kind !== "unresolved" || notice.onCheck === null) {
      throw new Error("expected an unresolved notice with another check");
    }

    text = "typed later";
    verify.mockResolvedValueOnce(true);
    act(notice.onCheck);

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledExactlyOnceWith({ hasLaterInput: true, isMounted: true }),
    );
    expect(result.current.notice).toBeNull();
  });

  it("stays unresolved after a failed check and settles once a new check finds the change", async () => {
    const onSaved = vi.fn();
    const verify = vi.fn<() => Promise<boolean>>().mockRejectedValueOnce(LOST_ANSWER);
    const { result } = renderOutcome();

    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved,
        refreshVerified: null,
        verify,
        write: lostWrite,
      }),
    );

    const { notice } = result.current;
    if (notice?.kind !== "unresolved" || notice.onCheck === null) {
      throw new Error("expected an unresolved notice with another check");
    }
    expect(notice.hasCheckFailed).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();

    verify.mockResolvedValueOnce(true);
    act(notice.onCheck);

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  });

  it("offers no check for a write that cannot be read back", async () => {
    const { result } = renderOutcome();

    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved: vi.fn(),
        refreshVerified: null,
        verify: null,
        write: lostWrite,
      }),
    );

    expect(result.current.notice).toEqual({
      hasCheckFailed: false,
      kind: "unresolved",
      onCheck: null,
    });
  });

  it("warns outside the closed form when the outcome stays unknown", async () => {
    let loseAnswer: () => void = () => undefined;
    const { result, unmount } = renderOutcome();
    const settled = result.current.submit({
      onRejected: vi.fn(),
      onSaved: vi.fn(),
      refreshVerified: null,
      verify: () => Promise.resolve(false),
      write: () =>
        new Promise((_resolve, reject) => {
          loseAnswer = () => reject(LOST_ANSWER);
        }),
    });

    unmount();
    loseAnswer();
    await settled;

    expect(toast.warning).toHaveBeenCalledExactlyOnceWith(
      messages.common.outcome.unknownTitle,
      expect.objectContaining({ description: messages.common.outcome.unresolved }),
    );
  });

  it.each([
    { reading: "finds something else", verify: () => Promise.resolve(false) },
    { reading: "fails", verify: () => Promise.reject(LOST_ANSWER) },
  ])("sends nothing again while the check $reading", async ({ verify }) => {
    const write = vi.fn(lostWrite);
    const { result } = renderOutcome();
    const submission = {
      onRejected: vi.fn(),
      onSaved: vi.fn(),
      refreshVerified: null,
      verify,
      write,
    };

    await act(() => result.current.submit(submission));
    await act(() => result.current.submit(submission));

    expect(write).toHaveBeenCalledOnce();
    expect(result.current.isUnresolved).toBe(true);
  });

  it("sends again after an unknown result only when the form reviewed it", async () => {
    const write = vi.fn(lostWrite);
    const { result } = renderOutcome();
    const submission = {
      onRejected: vi.fn(),
      onSaved: vi.fn(),
      refreshVerified: null,
      verify: null,
      write,
    };

    await act(() => result.current.submit(submission));
    await act(() => result.current.submit({ ...submission, allowsRepeat: true }));

    expect(write).toHaveBeenCalledTimes(2);
  });

  it("sends a corrected form after a refusal", async () => {
    const onSaved = vi.fn();
    const write = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiError(400, "Bad request"))
      .mockResolvedValueOnce("saved");
    const { result } = renderOutcome();
    const submission = {
      onRejected: vi.fn(),
      onSaved,
      refreshVerified: null,
      verify: null,
      write,
    };

    await act(() => result.current.submit(submission));
    await act(() => result.current.submit(submission));

    expect(write).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("runs one check at a time", async () => {
    const verify = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);
    const { result } = renderOutcome();
    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved: vi.fn(),
        refreshVerified: null,
        verify,
        write: lostWrite,
      }),
    );
    const { notice } = result.current;
    if (notice?.kind !== "unresolved" || notice.onCheck === null) {
      throw new Error("expected an unresolved notice with another check");
    }
    const { onCheck } = notice;

    act(() => {
      onCheck();
      onCheck();
    });

    await waitFor(() => expect(result.current.isBusy).toBe(false));
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("refreshes only the queries of the found change, and only once", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["/api/lists"], "lists");
    queryClient.setQueryData(["/api/profile"], "profile");
    const refreshVerified = vi.fn(() =>
      queryClient.invalidateQueries({ queryKey: ["/api/lists"] }),
    );
    const verify = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const { result } = renderOutcome({ queryClient });

    await act(() =>
      result.current.submit({
        onRejected: vi.fn(),
        onSaved: vi.fn(),
        refreshVerified,
        verify,
        write: lostWrite,
      }),
    );
    expect(refreshVerified).not.toHaveBeenCalled();
    const { notice } = result.current;
    if (notice?.kind !== "unresolved" || notice.onCheck === null) {
      throw new Error("expected an unresolved notice with another check");
    }
    act(notice.onCheck);

    await waitFor(() => expect(result.current.notice).toBeNull());
    expect(refreshVerified).toHaveBeenCalledOnce();
    expect(queryClient.getQueryState(["/api/lists"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["/api/profile"])?.isInvalidated).toBe(false);
  });
});
