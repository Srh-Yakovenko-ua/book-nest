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
  captureFeedbackSession,
  clearRecoveryFeedback,
  dismissSavedToast,
  type FeedbackMessage,
  linkSavedToast,
  type RecoveryDurability,
  type RecoveryToastRequest,
  reserveTransientRecovery,
  showRecoveryCapacityReached,
  showRecoveryToast,
  showTrashFallback,
  showUnknownOutcome,
} from "./recovery-feedback";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const auth: { userId: Nullable<string> } = { userId: null };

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

function DeleteDuneButton({ deleted }: { deleted: Promise<void> }) {
  function startDelete() {
    const request = recoveryRequest({ name: "Dune" });
    void deleted.then(() => showRecoveryToast(request));
  }

  return (
    <button onClick={startDelete} type="button">
      Delete Dune
    </button>
  );
}

async function flushToastQueue() {
  toast("Toast queue flushed");
  await screen.findByText("Toast queue flushed");
}

function recoveryRequest({
  durability,
  name,
  run = () => Promise.resolve(restoredMessage(name)),
  targetKey = `book:${name}`,
}: RequestOptions): RecoveryToastRequest {
  const session = captureFeedbackSession();
  return {
    action: {
      accessibleLabel: `Restore ${name}`,
      label: "Undo",
      pendingTitle: `Restoring ${name}`,
      run,
    },
    durability: durability ?? { kind: "transient", reservation: reserveSlot(session) },
    message: { title: `${name} moved to trash`, tone: "success" },
    session,
    targetKey,
  };
}

function reserveSlot(session = captureFeedbackSession()) {
  const reservation = reserveTransientRecovery(session);
  if (reservation === null) throw new Error("No transient recovery slot left");
  return reservation;
}

function reserveSlots(count: number) {
  return Array.from({ length: count }, () => reserveSlot());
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

function trashDurability(name: string): RecoveryDurability {
  return {
    entityType: "book",
    fallback: { title: `${name} is in the trash`, tone: "info" },
    kind: "trash",
  };
}

beforeEach(() => {
  auth.userId = "reader-a";
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => auth.userId,
    refresh: () => Promise.resolve("token"),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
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

    auth.userId = "reader-b";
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
    auth.userId = null;
    showToaster();

    showRecoveryToast(recoveryRequest({ name: "Dune" }));

    expect(await screen.findByText("Dune moved to trash")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument();
  });

  it("shows nothing for a session captured before another reader signed in", async () => {
    showToaster();
    const request = recoveryRequest({ name: "Dune" });
    auth.userId = "reader-b";

    showRecoveryToast(request);
    await flushToastQueue();

    expect(screen.queryByText("Dune moved to trash")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Dune" })).not.toBeInTheDocument();
  });

  it("shows nothing for a session from before the reader signed out and back in", async () => {
    showToaster();
    const request = recoveryRequest({ name: "Dune" });
    auth.userId = null;
    clearRecoveryFeedback();
    auth.userId = "reader-a";

    showRecoveryToast(request);
    await flushToastQueue();

    expect(screen.queryByText("Dune moved to trash")).not.toBeInTheDocument();
  });

  it("still shows the undo after the component that started the delete unmounted", async () => {
    const deletion: { finish: () => void } = { finish: () => undefined };
    const deleted = new Promise<void>((resolve) => {
      deletion.finish = () => resolve();
    });
    showToaster();
    const view = renderWithProviders(<DeleteDuneButton deleted={deleted} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Dune" }));

    view.unmount();
    await act(async () => deletion.finish());

    expect(await screen.findByRole("button", { name: "Restore Dune" })).toBeInTheDocument();
  });

  it("keeps all six reserved undos and lets the waiting ones in as slots free up", async () => {
    showToaster();
    const names = ["Anna", "Beowulf", "Carmilla", "Dracula", "Emma", "Faust"];
    const requests = names.map((name) => recoveryRequest({ name }));
    for (const request of requests) showRecoveryToast(request);
    await screen.findByRole("button", { name: "Restore Carmilla" });

    await userEvent.click(actionButton("Anna"));
    await userEvent.click(
      within(toastTitled("Beowulf moved to trash")).getByRole("button", {
        name: messages.common.close,
      }),
    );
    await userEvent.click(actionButton("Carmilla"));

    expect(await screen.findByRole("button", { name: "Restore Faust" })).toBeInTheDocument();
    expect(actionButton("Dracula")).toBeInTheDocument();
    expect(actionButton("Emma")).toBeInTheDocument();
  });
});

describe("reserveTransientRecovery", () => {
  it("grants six reservations and refuses the seventh", () => {
    const session = captureFeedbackSession();
    const granted = Array.from({ length: 6 }, () => reserveTransientRecovery(session));

    expect(granted).not.toContain(null);
    expect(reserveTransientRecovery(session)).toBeNull();
  });

  it("grants a slot again once a reservation is released", () => {
    reserveSlots(5);
    const last = reserveSlot();

    last.release();

    expect(reserveTransientRecovery(captureFeedbackSession())).not.toBeNull();
  });

  it("frees a single slot when the same reservation is released twice", () => {
    reserveSlots(5);
    const last = reserveSlot();

    last.release();
    last.release();
    reserveSlot();

    expect(reserveTransientRecovery(captureFeedbackSession())).toBeNull();
  });

  it("counts a shown undo once instead of again for the reservation it used", () => {
    showRecoveryToast(recoveryRequest({ name: "Dune" }));
    const session = captureFeedbackSession();

    const granted = Array.from({ length: 5 }, () => reserveTransientRecovery(session));

    expect(granted).not.toContain(null);
  });

  it("refuses a reservation for a session captured before another reader signed in", () => {
    const staleSession = captureFeedbackSession();
    auth.userId = "reader-b";

    expect(reserveTransientRecovery(staleSession)).toBeNull();
  });

  it("makes room by sending the newest waiting trash undo to the trash", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }
    for (const name of ["Dracula", "Emma"]) {
      showRecoveryToast(recoveryRequest({ durability: trashDurability(name), name }));
    }
    showRecoveryToast(recoveryRequest({ name: "Faust" }));

    const reservation = reserveTransientRecovery(captureFeedbackSession());

    expect(reservation).not.toBeNull();
    expect(await screen.findByText("Emma is in the trash")).toBeInTheDocument();
    expect(
      within(toastTitled("Emma is in the trash")).getByRole("link", {
        name: messages.common.recovery.openTrash,
      }),
    ).toHaveAttribute("href", "/trash?type=book");
    expect(screen.queryByText("Dracula is in the trash")).not.toBeInTheDocument();
  });

  it("refuses a reservation when every live undo is transient", () => {
    for (const name of ["Anna", "Beowulf", "Carmilla", "Dracula", "Emma", "Faust"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }

    expect(reserveTransientRecovery(captureFeedbackSession())).toBeNull();
  });

  it("stops counting reservations taken before the feedback was cleared", () => {
    reserveSlots(6);

    clearRecoveryFeedback();

    const session = captureFeedbackSession();
    const granted = Array.from({ length: 6 }, () => reserveTransientRecovery(session));
    expect(granted).not.toContain(null);
  });

  it("ignores the release of a reservation taken before the feedback was cleared", () => {
    const stale = reserveSlot();
    clearRecoveryFeedback();
    reserveSlots(6);

    stale.release();

    expect(reserveTransientRecovery(captureFeedbackSession())).toBeNull();
  });
});

describe("showTrashFallback", () => {
  it("shows the message with a link to the trash", async () => {
    showToaster();

    showTrashFallback({
      entityType: "note",
      message: { title: "Note is in the trash", tone: "info" },
      session: captureFeedbackSession(),
    });

    expect(await screen.findByText("Note is in the trash")).toBeInTheDocument();
    expect(
      within(toastTitled("Note is in the trash")).getByRole("link", {
        name: messages.common.recovery.openTrash,
      }),
    ).toHaveAttribute("href", "/trash?type=note");
  });

  it("shows nothing for a session captured before another reader signed in", async () => {
    showToaster();
    const staleSession = captureFeedbackSession();
    auth.userId = "reader-b";
    clearRecoveryFeedback();

    showTrashFallback({
      entityType: "note",
      message: { title: "Note is in the trash", tone: "info" },
      session: staleSession,
    });
    await flushToastQueue();

    expect(screen.queryByText("Note is in the trash")).not.toBeInTheDocument();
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
      session: captureFeedbackSession(),
      title: messages.common.outcome.unknownTitle,
      toastId: "save-dune",
    });

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.getByText(messages.common.outcome.unknownDescription)).toBeInTheDocument();
    expect(screen.queryByText("Saving Dune")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("shows the warning for a session that is still current", async () => {
    showToaster();

    showUnknownOutcome({
      description: messages.common.outcome.unknownDescription,
      session: captureFeedbackSession(),
      title: messages.common.outcome.unknownTitle,
    });

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
  });

  it("shows nothing for a session captured before another reader signed in", async () => {
    showToaster();
    const staleSession = captureFeedbackSession();
    auth.userId = "reader-b";
    clearRecoveryFeedback();

    showUnknownOutcome({
      description: messages.common.outcome.unknownDescription,
      session: staleSession,
      title: messages.common.outcome.unknownTitle,
    });
    await flushToastQueue();

    expect(screen.queryByText(messages.common.outcome.unknownTitle)).not.toBeInTheDocument();
  });
});

describe("showRecoveryCapacityReached", () => {
  it("shows the capacity notice as a warning toast", async () => {
    showToaster();

    showRecoveryCapacityReached(messages.common.recovery.capacityReached);

    expect(await screen.findByText(messages.common.recovery.capacityReached)).toBeInTheDocument();
    expect(toastTitled(messages.common.recovery.capacityReached)).toHaveAttribute(
      "data-type",
      "warning",
    );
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

describe("toast lifetime", () => {
  const SONNER_UNMOUNT_DELAY_MS = 200;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  async function passTime(ms: number) {
    await act(() => vi.advanceTimersByTimeAsync(ms));
  }

  it("keeps a trash fallback with its trash link for ten seconds", async () => {
    showToaster();
    showTrashFallback({
      entityType: "note",
      message: { title: "Note is in the trash", tone: "info" },
      session: captureFeedbackSession(),
    });
    await passTime(0);

    await passTime(9_000);
    expect(
      within(toastTitled("Note is in the trash")).getByRole("link", {
        name: messages.common.recovery.openTrash,
      }),
    ).toBeInTheDocument();

    await passTime(1_000 + SONNER_UNMOUNT_DELAY_MS);
    expect(screen.queryByText("Note is in the trash")).not.toBeInTheDocument();
  });

  it("keeps the trash link of an undo pushed out by a reservation for ten seconds", async () => {
    showToaster();
    for (const name of ["Anna", "Beowulf", "Carmilla"]) {
      showRecoveryToast(recoveryRequest({ name }));
    }
    for (const name of ["Dracula", "Emma"]) {
      showRecoveryToast(recoveryRequest({ durability: trashDurability(name), name }));
    }
    showRecoveryToast(recoveryRequest({ name: "Faust" }));
    reserveSlot();
    await passTime(0);

    await passTime(9_000);
    expect(
      within(toastTitled("Emma is in the trash")).getByRole("link", {
        name: messages.common.recovery.openTrash,
      }),
    ).toBeInTheDocument();

    await passTime(1_000 + SONNER_UNMOUNT_DELAY_MS);
    expect(screen.queryByText("Emma is in the trash")).not.toBeInTheDocument();
  });

  it("lets a plain message without a link go after four seconds", async () => {
    auth.userId = null;
    showToaster();
    showRecoveryToast(recoveryRequest({ name: "Dune" }));
    await passTime(0);

    await passTime(3_000);
    expect(screen.getByText("Dune moved to trash")).toBeInTheDocument();

    await passTime(1_000 + SONNER_UNMOUNT_DELAY_MS);
    expect(screen.queryByText("Dune moved to trash")).not.toBeInTheDocument();
  });

  it("lets the capacity notice go after four seconds", async () => {
    showToaster();
    showRecoveryCapacityReached(messages.common.recovery.capacityReached);
    await passTime(0);

    await passTime(3_000);
    expect(screen.getByText(messages.common.recovery.capacityReached)).toBeInTheDocument();

    await passTime(1_000 + SONNER_UNMOUNT_DELAY_MS);
    expect(screen.queryByText(messages.common.recovery.capacityReached)).not.toBeInTheDocument();
  });
});

describe("saved toast", () => {
  it("goes away even when it is dismissed before it reaches the screen", async () => {
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      queueMicrotask(() => callback(0));
      return 0;
    });
    showToaster();
    const write = { id: "dune" };

    linkSavedToast({ toastId: toast.success("Dune saved"), write });
    dismissSavedToast(write);

    await flushToastQueue();
    await waitFor(() => expect(screen.queryByText("Dune saved")).not.toBeInTheDocument());
  });
});
