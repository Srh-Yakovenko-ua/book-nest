import type { UserView } from "@app/shared";

import { onlineManager } from "@tanstack/react-query";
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

const NETWORK_LOSS = new TypeError("Failed to fetch");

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
  onlineManager.setOnline(true);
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
  function startMutation({
    mutationKey,
    onSuccess,
  }: { mutationKey?: readonly unknown[]; onSuccess?: () => Promise<string> } = {}) {
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const answer = deferred<string>();
    const callbacks = { onError: vi.fn(), onSettled: vi.fn(), onSuccess: vi.fn(onSuccess) };
    const continued = vi.fn();
    const failed = vi.fn();
    const finished = vi.fn();
    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => answer.promise, mutationKey, ...callbacks });
    void mutation.execute(undefined).then(continued, failed).finally(finished);
    return { answer, callbacks, continued, failed, finished, queryClient };
  }

  it.each([
    { outcome: "succeeds", settle: (answer: PendingAnswer) => answer.resolve("saved") },
    {
      outcome: "fails",
      settle: (answer: PendingAnswer) => answer.reject(new SessionSupersededError()),
    },
    { outcome: "loses its answer", settle: (answer: PendingAnswer) => answer.reject(NETWORK_LOSS) },
  ])(
    "ends a save that $outcome after a new sign-in without its old effects",
    async ({ settle }) => {
      const { answer, callbacks, continued, finished } = startMutation();
      await flushCallbacks();

      signIn();
      settle(answer);
      await flushCallbacks();

      expect(callbacks.onSuccess).not.toHaveBeenCalled();
      expect(callbacks.onError).not.toHaveBeenCalled();
      expect(callbacks.onSettled).not.toHaveBeenCalled();
      expect(continued).not.toHaveBeenCalled();
      expect(finished).toHaveBeenCalledTimes(1);
    },
  );

  it("rejects the awaiting code of an old save with the superseded session", async () => {
    const { answer, failed } = startMutation();
    await flushCallbacks();

    signOut();
    answer.resolve("saved");
    await flushCallbacks();

    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(SessionSupersededError));
  });

  it("stops a save whose success callback was already waiting", async () => {
    const refreshed = deferred<string>();
    const { answer, callbacks, continued, failed } = startMutation({
      onSuccess: () => refreshed.promise,
    });
    answer.resolve("saved");
    await flushCallbacks();

    signIn();
    refreshed.resolve("read again");
    await flushCallbacks();

    expect(callbacks.onSettled).not.toHaveBeenCalled();
    expect(continued).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(SessionSupersededError));
  });

  it("does not hold back a save of the next reader", async () => {
    const { answer, queryClient } = startMutation();
    signIn();
    const onSuccess = vi.fn();
    const saved = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: () => Promise.resolve("next"), onSuccess })
      .execute(undefined);
    answer.resolve("previous");

    await expect(act(() => saved)).resolves.toBe("next");
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("drops the queued saves of the previous reader and sends the next reader's at once", async () => {
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const running = deferred<string>();
    const sendQueued = vi.fn(() => Promise.resolve("queued"));
    const sendNext = vi.fn(() => Promise.resolve("next"));
    const failed = vi.fn();
    const save = (mutationFn: () => Promise<string>) =>
      queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn, scope: { id: "queue-order" } })
        .execute(undefined);
    save(() => running.promise).catch(failed);
    save(sendQueued).catch(failed);
    await flushCallbacks();

    signIn();
    const saved = save(sendNext);
    await flushCallbacks();

    expect(sendNext).toHaveBeenCalledTimes(1);
    await expect(saved).resolves.toBe("next");
    expect(sendQueued).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(SessionSupersededError));

    running.resolve("saved");
    await flushCallbacks();

    expect(sendQueued).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("never sends a save that waited offline for the previous reader", async () => {
    onlineManager.setOnline(false);
    const send = vi.fn(() => Promise.resolve("saved"));
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const failed = vi.fn();
    void queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: send })
      .execute(undefined)
      .catch(failed);
    await flushCallbacks();

    signIn();
    onlineManager.setOnline(true);
    await act(() => queryClient.resumePausedMutations());
    await flushCallbacks();

    expect(send).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(SessionSupersededError));
  });

  it("never sends a sign-in that waited offline once another reader has signed in", async () => {
    onlineManager.setOnline(false);
    const send = vi.fn(() => Promise.resolve("signed in"));
    const { queryClient } = renderWithProviders(<SessionWatcher />);
    const failed = vi.fn();
    void queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: send, mutationKey: authKeys.sessionChange })
      .execute(undefined)
      .catch(failed);
    await flushCallbacks();

    signIn();
    onlineManager.setOnline(true);
    await act(() => queryClient.resumePausedMutations());
    await flushCallbacks();

    expect(send).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(SessionSupersededError));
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
    const { answer, continued } = startMutation({ mutationKey: authKeys.sessionChange });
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
