import "@testing-library/jest-dom/vitest";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import {
  makeTimelineEventDetailView,
  makeTimelineEventView,
  makeTimelineView,
} from "../model/timeline.fixtures";
import { MoveEventDialog } from "./move-event-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const copy = messages.timeline.moveDialog;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const EVENT = makeTimelineEventView({ id: "event-1", timelineId: "line-1" });
const LINES = [
  makeTimelineView({ id: "line-1", name: "Основна лінія" }),
  makeTimelineView({ id: "line-2", isDefault: false, name: "Флешбеки", position: 1 }),
];

async function chooseTarget() {
  await userEvent.click(targetField());
  await userEvent.click(await screen.findByRole("option", { name: "Флешбеки" }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mountDialog(timelines = LINES) {
  const onOpenChange = vi.fn();
  renderWithProviders(
    <MoveEventDialog
      bookId="book-1"
      event={EVENT}
      onOpenChange={onOpenChange}
      timelines={timelines}
    />,
  );
  return { onOpenChange };
}

function moveCalls() {
  return fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");
}

function respondToMove(respond: () => Promise<Response>, storedTimelineId = "line-1") {
  fetchMock.mockImplementation((_input, init) =>
    (init?.method ?? "GET") === "GET"
      ? Promise.resolve(
          jsonResponse(makeTimelineEventDetailView({ ...EVENT, timelineId: storedTimelineId })),
        )
      : respond(),
  );
}

function submitButton() {
  return screen.getByRole("button", { name: copy.confirm });
}

function targetField() {
  return screen.getByRole("combobox", { name: copy.targetLabel });
}

beforeEach(() => {
  fetchMock.mockReset();
  respondToMove(() => Promise.resolve(jsonResponse({ ...EVENT, timelineId: "line-2" })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("MoveEventDialog", () => {
  it("asks for a target line, focuses the field and sends nothing", async () => {
    mountDialog();

    await userEvent.click(submitButton());

    expect(screen.getByText(copy.targetRequired)).toBeInTheDocument();
    expect(targetField()).toHaveAccessibleDescription(copy.targetRequired);
    await waitFor(() => expect(targetField()).toHaveFocus());
    expect(moveCalls()).toHaveLength(0);
  });

  it("moves the event with the version it was opened with and closes", async () => {
    const { onOpenChange } = mountDialog();
    await chooseTarget();

    await userEvent.click(submitButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(JSON.parse(String(moveCalls()[0]?.[1]?.body))).toEqual({
      expectedUpdatedAt: EVENT.updatedAt,
      targetTimelineId: "line-2",
    });
    expect(toast.success).toHaveBeenCalledWith(messages.timeline.toast.moved);
  });

  it("cannot be closed while the move is pending", async () => {
    respondToMove(() => new Promise<Response>(() => {}));
    const { onOpenChange } = mountDialog();
    await chooseTarget();
    await userEvent.click(submitButton());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled(),
    );

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(moveCalls()).toHaveLength(1);
  });

  it("keeps the chosen line after a refusal", async () => {
    respondToMove(() => Promise.resolve(jsonResponse({ message: "refused" }, 400)));
    const { onOpenChange } = mountDialog();
    await chooseTarget();

    await userEvent.click(submitButton());

    expect(await screen.findByText(messages.common.form.errors.fallback)).toBeInTheDocument();
    expect(targetField()).toHaveTextContent("Флешбеки");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes after an unknown answer once the event is stored in the chosen line", async () => {
    respondToMove(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)), "line-2");
    const { onOpenChange } = mountDialog();
    await chooseTarget();

    await userEvent.click(submitButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(moveCalls()).toHaveLength(1);
  });

  it("explains that there is no other line and offers only to close", async () => {
    mountDialog(LINES.slice(0, 1));

    expect(screen.getByText(copy.noOtherLines)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.confirm })).not.toBeInTheDocument();
  });
});
