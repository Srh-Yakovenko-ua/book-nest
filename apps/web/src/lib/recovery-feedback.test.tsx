import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  clearRecoveryFeedback,
  type FeedbackMessage,
  type RecoveryDurability,
  type RecoveryToastRequest,
  showRecoveryToast,
  showUnknownOutcome,
} from "./recovery-feedback";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const session: { userId: Nullable<string> } = { userId: null };

type RequestOptions = {
  durability?: RecoveryDurability;
  name: string;
  run?: () => Promise<FeedbackMessage>;
  targetKey?: string;
};

function actionButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Restore ${name}` });
}

function deferredOutcome() {
  const deferred: { resolve: (message: FeedbackMessage) => void } = { resolve: () => undefined };
  const promise = new Promise<FeedbackMessage>((resolve) => {
    deferred.resolve = resolve;
  });
  return { promise, resolve: (message: FeedbackMessage) => deferred.resolve(message) };
}

async function flushToastQueue() {
  toast("Toast queue flushed");
  await screen.findByText("Toast queue flushed");
}

function recoveryRequest({
  durability = { kind: "transient" },
  name,
  run = () => Promise.resolve(restoredMessage(name)),
  targetKey = `book:${name}`,
}: RequestOptions): RecoveryToastRequest {
  return {
    action: {
      accessibleLabel: `Restore ${name}`,
      label: "Undo",
      pendingTitle: `Restoring ${name}`,
      run,
    },
    durability,
    message: { title: `${name} moved to trash`, tone: "success" },
    targetKey,
  };
}

function restoredMessage(name: string): FeedbackMessage {
  return { title: `${name} restored`, tone: "success" };
}

function showToaster() {
  renderWithProviders(<Toaster closeButton />);
}

function toastTitled(title: string): HTMLElement {
  const item = screen
    .getAllByRole("listitem")
    .find((candidate) => within(candidate).queryByText(title) !== null);
  if (item === undefined) throw new Error(`No toast titled ${title}`);
  return item;
}

beforeEach(() => {
  session.userId = "reader-a";
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => session.userId,
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("showRecoveryToast", () => {
  it("runs the action once when the undo button is clicked twice", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));

    await userEvent.dblClick(await screen.findByRole("button", { name: "Restore Dune" }));

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("turns the same toast into the pending title and then into the result", async () => {
    const outcome = deferredOutcome();
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run: () => outcome.promise }));

    await userEvent.click(await screen.findByRole("button", { name: "Restore Dune" }));
    expect(await screen.findByText("Restoring Dune")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    await act(async () => outcome.resolve(restoredMessage("Dune")));

    expect(await screen.findByText("Dune restored")).toBeInTheDocument();
    expect(screen.queryByText("Restoring Dune")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("does not run the action when the toast is dismissed", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    await screen.findByRole("button", { name: "Restore Dune" });

    await userEvent.click(screen.getByRole("button", { name: messages.common.close }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("withdraws the toast without running when another reader signed in meanwhile", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    const undo = await screen.findByRole("button", { name: "Restore Dune" });

    session.userId = "reader-b";
    await userEvent.click(undo);

    await waitFor(() => expect(screen.queryByText("Dune moved to trash")).not.toBeInTheDocument());
    expect(run).not.toHaveBeenCalled();
  });

  it("replaces the armed toast of the same target with the newer one", async () => {
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", targetKey: "book:dune" }));
    await screen.findByRole("button", { name: "Restore Dune" });

    showRecoveryToast(recoveryRequest({ name: "Dune again", targetKey: "book:dune" }));

    expect(await screen.findByRole("button", { name: "Restore Dune again" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
  });

  it("shows at most three action toasts at once", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }

    await flushToastQueue();

    expect(actionButton("Anna")).toBeInTheDocument();
    expect(actionButton("Beowulf")).toBeInTheDocument();
    expect(actionButton("Carmilla")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Dracula" })).not.toBeInTheDocument();
  });

  it("lets the oldest queued toast in when an undo is used", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula", "Emma"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }

    await userEvent.click(await screen.findByRole("button", { name: "Restore Anna" }));
    await flushToastQueue();

    expect(actionButton("Dracula")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Emma" })).not.toBeInTheDocument();
  });

  it("lets the next queued toast in when an action toast is dismissed", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }
    await screen.findByRole("button", { name: "Restore Carmilla" });

    await userEvent.click(
      within(toastTitled("Beowulf moved to trash")).getByRole("button", {
        name: messages.common.close,
      }),
    );

    expect(await screen.findByRole("button", { name: "Restore Dracula" })).toBeInTheDocument();
  });

  it("falls back to a plain message when a trash delete finds the queue full", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula", "Emma", "Faust"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }

    showRecoveryToast(
      recoveryRequest({
        durability: {
          entityType: "book",
          fallback: { title: "Gatsby is in the trash", tone: "info" },
          kind: "trash",
        },
        name: "Gatsby",
      }),
    );

    expect(await screen.findByText("Gatsby is in the trash")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Gatsby" })).not.toBeInTheDocument();
    expect(
      within(toastTitled("Gatsby is in the trash")).getByRole("link", {
        name: messages.common.recovery.openTrash,
      }),
    ).toHaveAttribute("href", "/trash?type=book");
  });

  it("shows a plain message without an undo when nobody is signed in", async () => {
    session.userId = null;
    showToaster();

    showRecoveryToast(recoveryRequest({ name: "Dune" }));

    expect(await screen.findByText("Dune moved to trash")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument();
  });
});

describe("clearRecoveryFeedback", () => {
  it("drops shown and queued action toasts", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }
    await screen.findByRole("button", { name: "Restore Carmilla" });

    clearRecoveryFeedback();
    showRecoveryToast(recoveryRequest({ name: "Emma" }));

    expect(await screen.findByRole("button", { name: "Restore Emma" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Anna" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Restore Dracula" })).not.toBeInTheDocument();
  });

  it("discards the result of an undo that was still running", async () => {
    const outcome = deferredOutcome();
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run: () => outcome.promise }));
    await userEvent.click(await screen.findByRole("button", { name: "Restore Dune" }));
    await screen.findByText("Restoring Dune");

    clearRecoveryFeedback();
    await waitFor(() => expect(screen.queryByText("Restoring Dune")).not.toBeInTheDocument());
    await act(async () => outcome.resolve(restoredMessage("Dune")));
    await flushToastQueue();

    expect(screen.queryByText("Dune restored")).not.toBeInTheDocument();
  });
});

describe("showUnknownOutcome", () => {
  it("shows the warning in place of the toast it was given", async () => {
    showToaster();
    toast.loading("Saving Dune", { id: "save-dune" });
    await screen.findByText("Saving Dune");

    showUnknownOutcome({
      description: messages.common.outcome.unknownDescription,
      title: messages.common.outcome.unknownTitle,
      toastId: "save-dune",
    });

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.getByText(messages.common.outcome.unknownDescription)).toBeInTheDocument();
    expect(screen.queryByText("Saving Dune")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});

describe("undo countdown", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  });

  function setDocumentHidden(hidden: boolean) {
    vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  }

  it("withdraws the undo once ten seconds pass in view", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    await screen.findByRole("button", { name: "Restore Dune" });

    vi.advanceTimersByTime(10_000);

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps the undo working just before the ten seconds run out", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    const undo = await screen.findByRole("button", { name: "Restore Dune" });

    vi.advanceTimersByTime(9_750);
    await userEvent.click(undo);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("pauses while focus is inside the toast", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    const undo = await screen.findByRole("button", { name: "Restore Dune" });

    undo.focus();
    vi.advanceTimersByTime(15_000);
    await userEvent.click(undo);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("resumes once focus leaves the toast", async () => {
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune" }));
    const undo = await screen.findByRole("button", { name: "Restore Dune" });
    undo.focus();
    vi.advanceTimersByTime(15_000);

    undo.blur();
    vi.advanceTimersByTime(10_000);

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
  });

  it("pauses while the page is hidden", async () => {
    const run = vi.fn(() => Promise.resolve(restoredMessage("Dune")));
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune", run }));
    const undo = await screen.findByRole("button", { name: "Restore Dune" });

    setDocumentHidden(true);
    vi.advanceTimersByTime(15_000);
    setDocumentHidden(false);
    await userEvent.click(undo);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("resumes once the page is visible again", async () => {
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune" }));
    await screen.findByRole("button", { name: "Restore Dune" });
    setDocumentHidden(true);
    vi.advanceTimersByTime(15_000);

    setDocumentHidden(false);
    vi.advanceTimersByTime(10_000);

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument(),
    );
  });
});
