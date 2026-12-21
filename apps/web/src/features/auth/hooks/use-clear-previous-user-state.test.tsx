import type { UserView } from "@app/shared";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FeedbackMessage } from "@/lib/recovery-feedback";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge, SessionSupersededError } from "@/lib/auth-bridge";
import {
  captureFeedbackSession,
  clearRecoveryFeedback,
  reserveTransientRecovery,
  showRecoveryToast,
} from "@/lib/recovery-feedback";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { authKeys } from "../api/auth-keys";
import { useAuthStore } from "../model/auth-store";
import { useClearPreviousUserState } from "./use-clear-previous-user-state";

type PendingAnswer = ReturnType<typeof deferred<string>>;

const reader = {
  createdAt: "2026-01-01T00:00:00.000Z",
  dateOfBirth: null,
  email: "first-reader@book.nest",
  emailVerified: true,
  id: "6f1c2a3e-8b4d-4e5f-9a6b-1c2d3e4f5a6b",
  name: "First Reader",
  nickname: null,
  role: "user",
} satisfies UserView;

function deferred<T>() {
  let reject: (reason: unknown) => void = () => undefined;
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settleWith, failWith) => {
    reject = failWith;
    resolve = settleWith;
  });
  return { promise, reject, resolve };
}

function flushCallbacks() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

function SessionWatcher() {
  useClearPreviousUserState();
  return null;
}

function showUndo(name: string, run: () => Promise<FeedbackMessage>) {
  const session = captureFeedbackSession();
  const reservation = reserveTransientRecovery(session);
  if (reservation === null) throw new Error(`No transient recovery slot for ${name}`);
  showRecoveryToast({
    action: {
      accessibleLabel: `Restore ${name}`,
      label: "Undo",
      pendingTitle: `Restoring ${name}`,
      run,
    },
    durability: { kind: "transient", reservation },
    message: { title: `${name} moved to trash`, tone: "success" },
    session,
    targetKey: `book:${name}`,
  });
}

function signIn() {
  act(() => useAuthStore.getState().setSession("access-token", reader));
}

function signOut() {
  act(() => useAuthStore.getState().clearSession());
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => useAuthStore.getState().accessToken,
    getGeneration: () => useAuthStore.getState().generation,
    getUserId: () => useAuthStore.getState().user?.id ?? null,
    refresh: () => Promise.resolve("access-token"),
  });
  signIn();
});

afterEach(() => {
  clearRecoveryFeedback();
  signOut();
});

describe("useClearPreviousUserState", () => {
  it("drops the undo toasts of the reader who signed out", async () => {
    renderWithProviders(
      <>
        <SessionWatcher />
        <Toaster closeButton />
      </>,
    );
    showUndo("Dune", () => Promise.resolve({ title: "Dune restored", tone: "success" }));
    await screen.findByRole("button", { name: "Restore Dune" });

    signOut();

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
  });

  it("keeps a running undo from reporting into the next session", async () => {
    const outcome: { resolve: (message: FeedbackMessage) => void } = { resolve: () => undefined };
    renderWithProviders(
      <>
        <SessionWatcher />
        <Toaster closeButton />
      </>,
    );
    showUndo(
      "Dune",
      () =>
        new Promise<FeedbackMessage>((resolve) => {
          outcome.resolve = resolve;
        }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Restore Dune" }));
    await screen.findByText("Restoring Dune");

    signOut();
    await waitFor(() => expect(screen.queryByText("Restoring Dune")).not.toBeInTheDocument());
    signIn();
    await act(async () => outcome.resolve({ title: "Dune restored", tone: "success" }));
    showUndo("Emma", () => Promise.resolve({ title: "Emma restored", tone: "success" }));
    await screen.findByRole("button", { name: "Restore Emma" });

    expect(screen.queryByText("Dune restored")).not.toBeInTheDocument();
  });
});

describe("useClearPreviousUserState and pending mutations", () => {
  function startMutation(mutationKey?: readonly unknown[]) {
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const answer = deferred<string>();
    const callbacks = { onError: vi.fn(), onSettled: vi.fn(), onSuccess: vi.fn() };
    const continued = vi.fn();
    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => answer.promise, mutationKey, ...callbacks });
    void mutation.execute(undefined).then(continued, continued);
    return { answer, callbacks, continued };
  }

  it.each([
    { outcome: "succeeds", settle: (answer: PendingAnswer) => answer.resolve("saved") },
    {
      outcome: "fails",
      settle: (answer: PendingAnswer) => answer.reject(new SessionSupersededError()),
    },
  ])("runs nothing for a save that $outcome after a new sign-in", async ({ settle }) => {
    const { answer, callbacks, continued } = startMutation();
    await flushCallbacks();

    signIn();
    settle(answer);
    await flushCallbacks();

    expect(callbacks.onSuccess).not.toHaveBeenCalled();
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(callbacks.onSettled).not.toHaveBeenCalled();
    expect(continued).not.toHaveBeenCalled();
  });

  it("keeps the callbacks of a save when only the token is renewed", async () => {
    const { answer, callbacks, continued } = startMutation();
    await flushCallbacks();

    act(() => {
      useAuthStore.getState().renewSession("rotated-token", { ...reader });
    });
    answer.resolve("saved");
    await flushCallbacks();

    expect(callbacks.onSuccess).toHaveBeenCalledTimes(1);
    expect(continued).toHaveBeenCalledWith("saved");
  });

  it("lets the mutation that changes the session finish", async () => {
    const { answer, continued } = startMutation(authKeys.sessionChange);
    await flushCallbacks();

    signIn();
    answer.resolve("signed in");
    await flushCallbacks();

    expect(continued).toHaveBeenCalledWith("signed in");
  });

  it("cancels a private read that is still in flight", async () => {
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const answer = deferred<string>();
    const seen: { signal: AbortSignal | null } = { signal: null };
    void queryClient
      .fetchQuery({
        queryFn: ({ signal }) => {
          seen.signal = signal;
          return answer.promise;
        },
        queryKey: ["/api/books", "list"],
      })
      .catch(() => undefined);

    signOut();
    answer.resolve("private");
    await flushCallbacks();

    expect(seen.signal?.aborted).toBe(true);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });
});
