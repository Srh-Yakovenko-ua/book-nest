import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { useCloseGuard, useReleaseOrphanedHistorySentinel } from "./use-close-guard";

type GuardState = {
  isDirty: boolean;
  isOpen?: boolean;
  isPending?: boolean;
  isUnresolved?: boolean;
};

const discardChanges = messages.common.discardChanges;

const SENTINEL_ENTRY = {
  key: "sentinel-entry",
  storageKey: "closeGuard:entryKey",
} as const;

const PAGE_ENTRY = { page: "page" } as const;

const historyEntrySchema = z.object({ closeGuard: z.boolean().optional(), page: z.string() });

function closeButton() {
  return screen.getByRole("button", { name: "Close draft" });
}

function fakeHistory() {
  const states: unknown[] = [{ page: "previous" }, PAGE_ENTRY];
  let index = 1;
  vi.spyOn(window.history, "state", "get").mockImplementation(() => states[index]);
  vi.spyOn(window.history, "pushState").mockImplementation((state: unknown) => {
    states.splice(index + 1, states.length, state);
    index += 1;
  });
  vi.spyOn(window.history, "back").mockImplementation(() => {
    setTimeout(() => {
      index = Math.max(index - 1, 0);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
  });
  const nameOf = (state: unknown) => {
    const entry = historyEntrySchema.parse(state);
    return entry.closeGuard === true ? "sentinel" : entry.page;
  };
  return {
    current: () => nameOf(states[index]),
    entries: () => states.map(nameOf),
  };
}

async function goBack() {
  await act(async () => {
    window.history.back();
    await settleHistory();
  });
}

function GuardProbe({
  isDirty,
  isOpen = true,
  isPending = false,
  isUnresolved = false,
  onClose,
  onExit,
  onLeave,
}: GuardState & { onClose: () => void; onExit: () => void; onLeave: () => void }) {
  const [isClosed, setClosed] = useState(false);
  const guard = useCloseGuard({
    focusFallback: () => undefined,
    isDirty,
    isOpen: isOpen && !isClosed,
    isPending,
    isUnresolved,
    onClose: () => {
      setClosed(true);
      onClose();
    },
    onLeave,
  });

  return (
    <>
      <button onClick={guard.requestClose} type="button">
        Close draft
      </button>
      <button onClick={() => guard.requestExit(onExit)} type="button">
        Follow link
      </button>
      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function renderGuard(state: GuardState) {
  const onClose = vi.fn();
  const onExit = vi.fn();
  const onLeave = vi.fn();
  renderWithProviders(
    <GuardProbe {...state} onClose={onClose} onExit={onExit} onLeave={onLeave} />,
  );
  return { onClose, onExit, onLeave };
}

function SentinelReleaseProbe() {
  useReleaseOrphanedHistorySentinel();
  return null;
}

function settleHistory(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

function spyOnHistoryBack() {
  return vi.spyOn(window.history, "back").mockImplementation(() => {
    setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate")));
  });
}

function stubCurrentEntryKey(key: string) {
  vi.stubGlobal("navigation", { currentEntry: { key } });
}

function unloadIsWarned(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useCloseGuard leaving for a chosen place", () => {
  it("goes there at once when nothing has changed", async () => {
    const { onExit, onLeave } = renderGuard({ isDirty: false });

    await userEvent.click(screen.getByRole("button", { name: "Follow link" }));

    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("goes there only after the draft is thrown away", async () => {
    const { onClose, onExit } = renderGuard({ isDirty: true });

    await userEvent.click(screen.getByRole("button", { name: "Follow link" }));
    expect(onExit).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.confirm }));

    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
  });

  it("stays while a save is running", async () => {
    const { onClose, onExit } = renderGuard({ isDirty: false, isPending: true });

    await userEvent.click(screen.getByRole("button", { name: "Follow link" }));

    expect(onClose).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
    expect(unloadIsWarned()).toBe(true);
  });

  it("says that the result is unknown instead of promising a discard", async () => {
    const { onClose } = renderGuard({ isDirty: false, isUnresolved: true });

    await userEvent.click(closeButton());

    expect(await screen.findByText(messages.common.form.unknownExit)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("useCloseGuard closing", () => {
  it("closes at once when nothing has changed", async () => {
    const { onClose } = renderGuard({ isDirty: false });

    await userEvent.click(closeButton());

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before throwing away a changed draft", async () => {
    const { onClose } = renderGuard({ isDirty: true });

    await userEvent.click(closeButton());

    expect(
      await screen.findByRole("alertdialog", { name: discardChanges.title }),
    ).toHaveAccessibleDescription(discardChanges.description);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes once throwing away the changed draft is confirmed", async () => {
    const { onClose } = renderGuard({ isDirty: true });

    await userEvent.click(closeButton());
    await userEvent.click(
      within(await screen.findByRole("alertdialog", { name: discardChanges.title })).getByRole(
        "button",
        { name: discardChanges.confirm },
      ),
    );

    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    { draft: "clean", isDirty: false },
    { draft: "changed", isDirty: true },
  ])("ignores a close request while a $draft draft is saving", async ({ isDirty }) => {
    const { onClose } = renderGuard({ isDirty, isPending: true });

    await userEvent.click(closeButton());

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("useCloseGuard page unload", () => {
  it("warns before the page unloads while a changed draft is open", () => {
    renderGuard({ isDirty: true });

    expect(unloadIsWarned()).toBe(true);
  });

  it.each([
    { draft: "a clean draft is open", isDirty: false, isOpen: true },
    { draft: "a changed draft is already closed", isDirty: true, isOpen: false },
  ])("lets the page unload while $draft", ({ isDirty, isOpen }) => {
    renderGuard({ isDirty, isOpen });

    expect(unloadIsWarned()).toBe(false);
  });
});

describe("useCloseGuard browser history", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks once and stays when the browser goes back from a changed draft", async () => {
    const history = fakeHistory();
    const { onClose, onLeave } = renderGuard({ isDirty: true });

    await goBack();
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.cancel }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    expect(history.entries()).toEqual(["previous", "page", "sentinel"]);
  });

  it("asks again after the draft was kept, then goes back exactly once", async () => {
    const history = fakeHistory();
    const { onClose, onLeave } = renderGuard({ isDirty: true });

    await goBack();
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.cancel }));
    await goBack();
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.confirm }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onLeave).not.toHaveBeenCalled();
    await waitFor(() => expect(history.current()).toBe("previous"));
    await settleHistory();
    expect(history.current()).toBe("previous");
  });

  it("lets the browser go back from a clean draft without a prompt", async () => {
    const history = fakeHistory();
    renderGuard({ isDirty: false });

    await goBack();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(history.current()).toBe("previous");
  });

  it("stays without a prompt while a save is running", async () => {
    const history = fakeHistory();
    const { onClose } = renderGuard({ isDirty: true, isPending: true });

    await goBack();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(history.current()).toBe("sentinel");
  });

  it("releases its history entry when the draft is thrown away by closing", async () => {
    const history = fakeHistory();
    const { onLeave } = renderGuard({ isDirty: true });

    await userEvent.click(closeButton());
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.confirm }));

    await waitFor(() => expect(onLeave).toHaveBeenCalledOnce());
    expect(history.current()).toBe("page");
  });

  it("settles the child draft before asking about the parent draft", async () => {
    const history = fakeHistory();
    const onParentClose = vi.fn();
    const onChildClose = vi.fn();
    renderWithProviders(
      <>
        <GuardProbe isDirty onClose={onParentClose} onExit={vi.fn()} onLeave={vi.fn()} />
        <GuardProbe isDirty onClose={onChildClose} onExit={vi.fn()} onLeave={vi.fn()} />
      </>,
    );

    await goBack();
    expect(await screen.findAllByRole("alertdialog")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: discardChanges.confirm }));

    expect(onChildClose).toHaveBeenCalledOnce();
    expect(onParentClose).not.toHaveBeenCalled();
    expect(history.current()).toBe("sentinel");

    await act(settleHistory);
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.confirm }));

    expect(onChildClose).toHaveBeenCalledOnce();
    expect(onParentClose).toHaveBeenCalledOnce();
    await waitFor(() => expect(history.current()).toBe("previous"));
  });
});

describe("history sentinel recognised by its navigation entry key", () => {
  beforeEach(() => {
    window.history.replaceState(null, "");
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  describe("useCloseGuard", () => {
    it("steps back off its sentinel entry on close after the state marker was replaced", async () => {
      stubCurrentEntryKey(SENTINEL_ENTRY.key);
      const historyBack = spyOnHistoryBack();
      const onClose = vi.fn();
      const onLeave = vi.fn();
      const view = renderWithProviders(
        <GuardProbe isDirty onClose={onClose} onExit={vi.fn()} onLeave={onLeave} />,
      );

      window.history.replaceState(null, "");
      await userEvent.click(closeButton());
      const prompt = await screen.findByRole("alertdialog", { name: discardChanges.title });
      await userEvent.click(within(prompt).getByRole("button", { name: discardChanges.confirm }));
      view.rerender(
        <GuardProbe isDirty isOpen={false} onClose={onClose} onExit={vi.fn()} onLeave={onLeave} />,
      );

      expect(historyBack).toHaveBeenCalledOnce();
    });
  });

  it("keeps the new page when a locale switch replaces the guarded entry", () => {
    const openedPath = window.location.pathname;
    stubCurrentEntryKey(SENTINEL_ENTRY.key);
    const historyBack = spyOnHistoryBack();
    const view = renderWithProviders(
      <GuardProbe isDirty onClose={vi.fn()} onExit={vi.fn()} onLeave={vi.fn()} />,
    );

    window.history.replaceState(null, "", "/en/books/new");
    view.unmount();

    expect(historyBack).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(SENTINEL_ENTRY.storageKey)).toBeNull();
    window.history.replaceState(null, "", openedPath);
  });

  describe("useReleaseOrphanedHistorySentinel", () => {
    it("steps back once when the current entry key is the stored sentinel key", () => {
      stubCurrentEntryKey(SENTINEL_ENTRY.key);
      window.sessionStorage.setItem(SENTINEL_ENTRY.storageKey, SENTINEL_ENTRY.key);
      const historyBack = spyOnHistoryBack();

      renderWithProviders(<SentinelReleaseProbe />);

      expect(historyBack).toHaveBeenCalledOnce();
    });

    it("stays when the current entry key differs from the stored sentinel key", () => {
      stubCurrentEntryKey("another-entry");
      window.sessionStorage.setItem(SENTINEL_ENTRY.storageKey, SENTINEL_ENTRY.key);
      const historyBack = spyOnHistoryBack();

      renderWithProviders(<SentinelReleaseProbe />);

      expect(historyBack).not.toHaveBeenCalled();
    });

    it("stays when the browser has no navigation api and the entry has no marker", () => {
      window.sessionStorage.setItem(SENTINEL_ENTRY.storageKey, SENTINEL_ENTRY.key);
      const historyBack = spyOnHistoryBack();

      renderWithProviders(<SentinelReleaseProbe />);

      expect(historyBack).not.toHaveBeenCalled();
    });
  });
});
