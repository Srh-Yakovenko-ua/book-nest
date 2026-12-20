import type { UserView } from "@app/shared";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FeedbackMessage } from "@/lib/recovery-feedback";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import {
  captureFeedbackSession,
  clearRecoveryFeedback,
  reserveTransientRecovery,
  showRecoveryToast,
} from "@/lib/recovery-feedback";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { useAuthStore } from "../model/auth-store";
import { useClearPreviousUserState } from "./use-clear-previous-user-state";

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
    getUserId: () => useAuthStore.getState().user?.id ?? null,
    onRefreshFailed: () => useAuthStore.getState().clearSession(),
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
