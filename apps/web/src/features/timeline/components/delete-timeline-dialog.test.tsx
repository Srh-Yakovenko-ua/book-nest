import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { TIMELINE_ERROR_CODES } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeTimelineView } from "../model/timeline.fixtures";
import { DeleteTimelineDialog } from "./delete-timeline-dialog";

const copy = messages.timeline.manage.deleteLine;
const DELETED_AT = "2026-07-23T10:00:00.000Z";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const TARGET = makeTimelineView({
  eventsCount: 4,
  id: "line-3",
  isDefault: false,
  name: "Флешбеки",
  position: 2,
});

const DEFAULT_LINE = makeTimelineView({
  colorKey: "sage",
  eventsCount: 6,
  id: "line-2",
  isDefault: true,
  name: "Основна лінія",
  position: 1,
});

const FIRST_ALTERNATIVE = makeTimelineView({
  colorKey: "honey",
  eventsCount: 1,
  id: "line-1",
  isDefault: false,
  name: "Пролог",
  position: 0,
});

function acknowledgement(): HTMLElement {
  return screen.getByRole("checkbox", { name: copy.acknowledgeDelete });
}

async function chooseDeleteWithEvents() {
  await userEvent.click(await screen.findByRole("radio", { name: copy.strategyDelete }));
}

function confirmButton(name: string = copy.confirmDelete): HTMLElement {
  return screen.getByRole("button", { name });
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(([, init]) => isDelete(init));
}

function deleteParams(index = 0): URLSearchParams {
  return new URL(String(deleteCalls()[index]?.[0]), "http://localhost").searchParams;
}

function deletionReceipt(): Response {
  return jsonResponse({
    deletedAt: DELETED_AT,
    purgeAt: "2026-07-30T10:00:00.000Z",
    timelineId: "line-3",
  });
}

function dialogProps(props: Partial<Parameters<typeof DeleteTimelineDialog>[0]> = {}) {
  return {
    bookId: "book-1",
    onClose: vi.fn(),
    onDeleted: vi.fn(),
    timeline: TARGET,
    timelines: [FIRST_ALTERNATIVE, DEFAULT_LINE, TARGET],
    ...props,
  };
}

function isDelete(init?: RequestInit) {
  return (init?.method ?? "GET").toUpperCase() === "DELETE";
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mountDialog(props: Partial<Parameters<typeof DeleteTimelineDialog>[0]> = {}) {
  const resolved = dialogProps(props);
  const view = renderWithProviders(
    <>
      <DeleteTimelineDialog {...resolved} />
      <Toaster />
    </>,
  );
  function closeDialog() {
    view.rerender(
      <>
        {null}
        <Toaster />
      </>,
    );
  }
  return { ...resolved, closeDialog };
}

function replyToDelete(responses: (() => Response)[]) {
  const queue = [...responses];
  fetchMock.mockImplementation((input, init) => {
    if (isDelete(init)) {
      const next = queue.shift();
      return next === undefined
        ? Promise.reject(new Error("unexpected DELETE"))
        : Promise.resolve(next());
    }
    if (new URL(String(input), "http://localhost").pathname === "/api/timelines/line-3/restore") {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(jsonResponse({ items: [] }));
  });
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  fetchMock.mockReset();
  replyToDelete([deletionReceipt]);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeleteTimelineDialog on the default line", () => {
  it("explains that the default line cannot be deleted and offers only Close", async () => {
    const props = mountDialog({ timeline: DEFAULT_LINE });

    const dialog = await screen.findByRole("alertdialog", { name: copy.blockedTitle });

    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    await userEvent.click(within(dialog).getByRole("button", { name: messages.common.close }));
    expect(props.onClose).toHaveBeenCalled();
    expect(deleteCalls()).toHaveLength(0);
  });
});

describe("DeleteTimelineDialog on an empty line", () => {
  it("deletes without a strategy, consenting to zero events", async () => {
    const props = mountDialog({ timeline: { ...TARGET, eventsCount: 0 } });
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();

    await userEvent.click(confirmButton());

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(deleteParams().get("expectedEventCount")).toBe("0");
    expect(deleteParams().has("strategy")).toBe(false);
  });

  it("confirms the deletion with a restore that targets the exact deletion", async () => {
    const props = mountDialog({ timeline: { ...TARGET, eventsCount: 0 } });
    await userEvent.click(confirmButton());
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
    props.closeDialog();

    expect(await screen.findByText(messages.timeline.toast.lineDeleted)).toBeInTheDocument();
    const restore = screen.getByRole("button", { name: "Відновити лінію «Флешбеки»" });
    expect(restore).toHaveTextContent(copy.feedback.restore);
    await userEvent.click(restore);

    expect(await screen.findByText(copy.feedback.restored)).toBeInTheDocument();
    const restoreCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    const restoreUrl = new URL(String(restoreCall?.[0]), "http://localhost");
    expect(restoreUrl.pathname).toBe("/api/timelines/line-3/restore");
    expect(restoreUrl.searchParams.get("expectedDeletedAt")).toBe(DELETED_AT);
  });
});

describe("DeleteTimelineDialog on a line with events", () => {
  it("preselects no choice and keeps the confirmation disabled", async () => {
    mountDialog();

    expect(await screen.findAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByRole("radio", { checked: true })).not.toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
  });

  it("requires the acknowledgement before deleting the events with the line", async () => {
    const props = mountDialog();
    await chooseDeleteWithEvents();
    expect(confirmButton()).toBeDisabled();

    await userEvent.click(acknowledgement());
    await userEvent.click(confirmButton());

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(deleteParams().get("strategy")).toBe("delete");
    expect(deleteParams().get("expectedEventCount")).toBe("4");
  });

  it("selects an option when its title or description text is clicked", async () => {
    mountDialog();

    await userEvent.click(await screen.findByText(copy.strategyMoveDescription));
    expect(screen.getByRole("radio", { name: copy.strategyMove })).toBeChecked();

    await userEvent.click(screen.getByText(copy.strategyDelete));
    expect(screen.getByRole("radio", { name: copy.strategyDelete })).toBeChecked();
  });

  it("forgets the acknowledgement when the reader switches choices", async () => {
    mountDialog();
    await chooseDeleteWithEvents();
    await userEvent.click(acknowledgement());

    await userEvent.click(screen.getByRole("radio", { name: copy.strategyMove }));
    await chooseDeleteWithEvents();

    expect(acknowledgement()).not.toBeChecked();
    expect(confirmButton()).toBeDisabled();
  });

  it("offers only the other lines as the move target", async () => {
    mountDialog();
    await userEvent.click(await screen.findByRole("radio", { name: copy.strategyMove }));

    await userEvent.click(screen.getByRole("combobox", { name: copy.targetLabel }));

    expect(await screen.findByRole("option", { name: "Пролог" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Основна лінія" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Флешбеки" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });

  it("offers no move when the book has no other line", async () => {
    mountDialog({ timelines: [TARGET] });

    expect(await screen.findByRole("radio", { name: copy.strategyDelete })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: copy.strategyMove })).not.toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(1);
  });

  it("deletes the events with the only line once acknowledged", async () => {
    const props = mountDialog({ timelines: [TARGET] });
    await chooseDeleteWithEvents();

    await userEvent.click(acknowledgement());
    await userEvent.click(confirmButton());

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(deleteParams().get("strategy")).toBe("delete");
    expect(deleteParams().has("targetTimelineId")).toBe(false);
  });

  it("moves the events to the chosen line before deleting it", async () => {
    const props = mountDialog();
    await userEvent.click(await screen.findByRole("radio", { name: copy.strategyMove }));
    await userEvent.click(screen.getByRole("combobox", { name: copy.targetLabel }));
    await userEvent.click(await screen.findByRole("option", { name: "Пролог" }));

    await userEvent.click(confirmButton(copy.confirmMove));

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(deleteParams().get("strategy")).toBe("move");
    expect(deleteParams().get("targetTimelineId")).toBe("line-1");
    expect(deleteParams().get("expectedEventCount")).toBe("4");
  });

  it("confirms a move with a restore of the line that targets the exact deletion", async () => {
    const props = mountDialog();
    await userEvent.click(await screen.findByRole("radio", { name: copy.strategyMove }));
    await userEvent.click(confirmButton(copy.confirmMove));
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
    props.closeDialog();

    expect(await screen.findByText(copy.feedback.movedDeleted)).toBeInTheDocument();
    const restore = screen.getByRole("button", { name: "Відновити лінію «Флешбеки»" });
    expect(restore).toHaveTextContent(copy.feedback.restoreLine);
    await userEvent.click(restore);

    expect(await screen.findByText(copy.feedback.restored)).toBeInTheDocument();
    const restoreCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(
      new URL(String(restoreCall?.[0]), "http://localhost").searchParams.get("expectedDeletedAt"),
    ).toBe(DELETED_AT);
  });
});

describe("DeleteTimelineDialog failures", () => {
  function impactChanged() {
    return jsonResponse(
      { code: TIMELINE_ERROR_CODES.impactChanged, details: { eventCount: 7 }, message: "changed" },
      409,
    );
  }

  it("shows the changed event count, resets the choice and warns inline", async () => {
    replyToDelete([impactChanged]);
    mountDialog();
    await chooseDeleteWithEvents();
    await userEvent.click(acknowledgement());

    await userEvent.click(confirmButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.impactChanged);
    expect(screen.getByText("Лінія «Флешбеки» містить 7 подій.")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { checked: true })).not.toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
    expect(deleteCalls()).toHaveLength(1);
  });

  it("consents to the changed event count on the next request", async () => {
    replyToDelete([impactChanged, deletionReceipt]);
    const props = mountDialog();
    await chooseDeleteWithEvents();
    await userEvent.click(acknowledgement());
    await userEvent.click(confirmButton());
    await screen.findByRole("alert");

    await chooseDeleteWithEvents();
    await userEvent.click(acknowledgement());
    await userEvent.click(confirmButton());

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(deleteParams(1).get("expectedEventCount")).toBe("7");
  });

  it("clears a rejected move target and explains why", async () => {
    replyToDelete([
      () =>
        jsonResponse(
          { code: TIMELINE_ERROR_CODES.invalidTargetTimeline, message: "invalid target" },
          422,
        ),
    ]);
    mountDialog();
    await userEvent.click(await screen.findByRole("radio", { name: copy.strategyMove }));

    await userEvent.click(confirmButton(copy.confirmMove));

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.invalidTarget);
    expect(screen.getByRole("combobox", { name: copy.targetLabel })).toHaveTextContent(
      copy.targetPlaceholder,
    );
    expect(confirmButton(copy.confirmMove)).toBeDisabled();
  });

  it("keeps the choice and explains a rejected delete inline", async () => {
    replyToDelete([() => jsonResponse({ code: "timeline_not_found", message: "gone" }, 404)]);
    const props = mountDialog();
    await userEvent.click(await screen.findByRole("radio", { name: copy.strategyMove }));

    await userEvent.click(confirmButton(copy.confirmMove));

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.error);
    expect(screen.getByRole("radio", { name: copy.strategyMove })).toBeChecked();
    expect(screen.getByRole("combobox", { name: copy.targetLabel })).toHaveTextContent(
      "Основна лінія",
    );
    expect(props.onDeleted).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("closes and admits an unknown outcome when the server fails", async () => {
    replyToDelete([() => jsonResponse({ message: "boom" }, 500)]);
    const props = mountDialog({ timeline: { ...TARGET, eventsCount: 0 } });

    await userEvent.click(confirmButton());

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(props.onClose).toHaveBeenCalled();
    expect(props.onDeleted).not.toHaveBeenCalled();
  });
});

describe("DeleteTimelineDialog closing", () => {
  it("returns to the parent on cancel", async () => {
    const props = mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.confirmation.cancel }),
    );

    expect(props.onClose).toHaveBeenCalled();
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it("stays open on Escape while deleting and reports the deletion once it lands", async () => {
    const deleting = deferredResponse();
    fetchMock.mockImplementation((_input, init) =>
      isDelete(init) ? deleting.promise : Promise.resolve(jsonResponse({ items: [] })),
    );
    const props = mountDialog({ timeline: { ...TARGET, eventsCount: 0 } });

    await userEvent.click(confirmButton());
    expect(
      await screen.findByRole("button", { name: messages.common.pending.deleting }),
    ).toBeDisabled();

    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("alertdialog", { name: copy.title })).toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();

    deleting.resolve(deletionReceipt());

    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("line-3"));
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
