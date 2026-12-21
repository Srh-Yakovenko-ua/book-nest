import "@testing-library/jest-dom/vitest";

import type { TimelineEventPreview } from "@app/shared";
import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type {
  TimelineGuardScope,
  TimelineReader,
  TimelineRevealGrants,
} from "../model/event-guard";
import type { TimelineProjection } from "../model/timeline-projection";

import { grantEventReveal, NO_REVEAL_GRANTS } from "../model/event-guard";
import {
  makeTimelineEventDetailView,
  makeTimelineEventPreview,
  makeTimelineEventRelationEntry,
  makeTimelineView,
} from "../model/timeline.fixtures";
import { EventDetailDialog } from "./event-detail-dialog";

type DialogProps = ComponentProps<typeof EventDetailDialog>;

const GUARDED = messages.timeline.guarded;

const FINISHED_READER: TimelineReader = { currentPage: null, state: "finished" };

const FINISHED_PROJECTION: TimelineProjection = {
  bulk: null,
  reader: { currentPage: null, pagesCount: 320, readingStatus: "finished" },
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function dialogProps(overrides: Partial<DialogProps> = {}): DialogProps {
  return {
    eventId: "event-1",
    guard: guardOf(FINISHED_READER),
    onDelete: vi.fn(),
    onEdit: vi.fn(),
    onHide: vi.fn(),
    onMove: vi.fn(),
    onOpenChange: vi.fn(),
    projection: FINISHED_PROJECTION,
    revealSession: 0,
    timelines: [],
    ...overrides,
  };
}

function guardOf(
  reader: TimelineReader,
  grants: TimelineRevealGrants = NO_REVEAL_GRANTS,
): TimelineGuardScope {
  return { bookId: "book-1", grants, reader };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function linkedTo(targetId: string, title: string) {
  return {
    incoming: [],
    outgoing: [
      makeTimelineEventRelationEntry({
        event: makeTimelineEventPreview({ id: targetId, title }),
        id: `relation-${targetId}`,
        relationType: "related",
      }),
    ],
  };
}

function renderDialog(props: Partial<DialogProps> = {}) {
  return renderWithProviders(<EventDetailDialog {...dialogProps(props)} />);
}

function respondByEventId(details: Record<string, unknown>) {
  fetchMock.mockImplementation((input) => {
    const eventId = String(input).split("/api/timeline-events/")[1];
    const detail = eventId === undefined ? undefined : details[eventId];
    if (detail === undefined) {
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    }
    return Promise.resolve(jsonResponse(detail));
  });
}

function respondWith(detail: unknown) {
  fetchMock.mockImplementation((input) => {
    if (String(input).includes("/api/timeline-events/")) {
      return Promise.resolve(jsonResponse(detail));
    }
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EventDetailDialog", () => {
  it("shows a loading placeholder while the event is fetched", () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));

    renderDialog();

    expect(screen.getByRole("dialog", { name: "Завантаження хронології" })).toBeInTheDocument();
  });

  it("renders the event heading, summary and context block", async () => {
    respondWith(
      makeTimelineEventDetailView({
        chapter: "Розділ 5",
        location: "Визима",
        pageNumber: 200,
        storyTime: "Світанок",
        summary: "Геральт викриває справжнього вбивцю",
        title: "Викриття у Визимі",
      }),
    );

    renderDialog();

    expect(await screen.findByText("Викриття у Визимі")).toBeInTheDocument();
    expect(screen.getByText("Геральт викриває справжнього вбивцю")).toBeInTheDocument();
    expect(screen.getByText("Контекст")).toBeInTheDocument();
    expect(screen.getByText("Розділ 5")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
    expect(screen.getByText("Світанок")).toBeInTheDocument();
    expect(screen.getByText("Визима")).toBeInTheDocument();
  });

  it("omits the context block when the event has no place details", async () => {
    respondWith(makeTimelineEventDetailView({ title: "Без контексту" }));

    renderDialog();

    expect(await screen.findByText("Без контексту")).toBeInTheDocument();
    expect(screen.queryByText("Контекст")).not.toBeInTheDocument();
  });

  it("marks a spoiler event in the header once it is revealed", async () => {
    const event = makeTimelineEventDetailView({ id: "event-1", isSpoiler: true });
    respondWith(event);

    renderDialog({
      guard: guardOf(FINISHED_READER, {
        bulk: null,
        events: grantEventReveal({ event, grants: NO_REVEAL_GRANTS.events }),
      }),
    });

    expect(await screen.findByText(messages.timeline.spoiler.label)).toBeInTheDocument();
  });

  it("lists related events from both directions with their relation labels", async () => {
    respondWith(
      makeTimelineEventDetailView({
        relations: {
          incoming: [
            makeTimelineEventRelationEntry({
              direction: "incoming",
              event: makeTimelineEventPreview({ id: "cause", title: "Пророцтво відьми" }),
              id: "rel-in",
              relationType: "foreshadows",
            }),
          ],
          outgoing: [
            makeTimelineEventRelationEntry({
              direction: "outgoing",
              event: makeTimelineEventPreview({ id: "effect", title: "Наслідок битви" }),
              id: "rel-out",
              relationType: "foreshadows",
            }),
          ],
        },
      }),
    );

    renderDialog();

    expect(await screen.findByText("Пов’язані події")).toBeInTheDocument();
    expect(screen.getByText("Передвіщає")).toBeInTheDocument();
    expect(screen.getByText("Передвіщено подією")).toBeInTheDocument();
    expect(screen.getByText("Наслідок битви")).toBeInTheDocument();
    expect(screen.getByText("Пророцтво відьми")).toBeInTheDocument();
  });

  it("shows the resolving event for a resolved thread", async () => {
    respondWith(
      makeTimelineEventDetailView({
        resolvedBy: makeTimelineEventPreview({ id: "resolver", title: "Викриття зрадника" }),
        threadStatus: "resolved",
      }),
    );

    renderDialog();

    expect(await screen.findByText("Розв’язано подією")).toBeInTheDocument();
    expect(screen.getByText("Викриття зрадника")).toBeInTheDocument();
  });

  it("names the threads this event closes", async () => {
    respondWith(
      makeTimelineEventDetailView({
        resolves: [makeTimelineEventPreview({ id: "open-1", title: "Хто вбив старосту" })],
      }),
    );

    renderDialog();

    expect(await screen.findByText("Ця подія розв’язує")).toBeInTheDocument();
    expect(screen.getByText("Хто вбив старосту")).toBeInTheDocument();
  });

  it("recovers from a failed request through retry", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeTimelineEventDetailView({ title: "Відновлена подія" }))),
    );

    renderDialog();

    await userEvent.click(await screen.findByRole("button", { name: "Повторити" }));

    expect(await screen.findByText("Відновлена подія")).toBeInTheDocument();
  });
});

describe("EventDetailDialog guard", () => {
  const HIDDEN = messages.common.spoiler.hidden;
  const READING_AT_100: TimelineReader = { currentPage: 100, state: "comparable" };

  function markedEvent() {
    return makeTimelineEventDetailView({
      id: "event-1",
      isSpoiler: true,
      summary: "Небезпечний спойлер",
      title: "Смерть наставника",
    });
  }

  it("hides a guarded event until the reader asks to see it", async () => {
    respondWith(markedEvent());

    renderDialog();

    expect(await screen.findByRole("dialog", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.getAllByText(HIDDEN)).toHaveLength(2);
    expect(screen.queryByText("Смерть наставника")).not.toBeInTheDocument();
    expect(screen.queryByText("Небезпечний спойлер")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: GUARDED.reveal }));

    expect(await screen.findByRole("heading", { name: "Смерть наставника" })).toBeInTheDocument();
    expect(screen.getByText("Небезпечний спойлер")).toBeInTheDocument();
  });

  it("forgets a reveal made inside the dialog once it is closed and reopened", async () => {
    respondWith(markedEvent());
    const view = renderDialog();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("heading", { name: "Смерть наставника" });

    view.rerender(<EventDetailDialog {...dialogProps({ eventId: null })} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    view.rerender(<EventDetailDialog {...dialogProps()} />);

    expect(await screen.findByRole("dialog", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.queryByText("Смерть наставника")).not.toBeInTheDocument();
  });

  it("forgets a reveal made inside the dialog once the reveal session restarts", async () => {
    respondWith(markedEvent());
    const view = renderDialog();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("heading", { name: "Смерть наставника" });

    view.rerender(<EventDetailDialog {...dialogProps({ revealSession: 1 })} />);

    expect(await screen.findByRole("dialog", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.queryByText("Смерть наставника")).not.toBeInTheDocument();
  });

  it("hides an event revealed in the dialog again and reports it to the block", async () => {
    respondWith(markedEvent());
    const onHide = vi.fn();
    renderDialog({ onHide });
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("heading", { name: "Смерть наставника" });

    await userEvent.click(screen.getByRole("button", { name: GUARDED.hide }));

    expect(onHide).toHaveBeenCalledWith("event-1");
    expect(await screen.findByRole("dialog", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.queryByText("Смерть наставника")).not.toBeInTheDocument();
  });

  it("moves focus to the opposite control on reveal and on hide", async () => {
    respondWith(markedEvent());
    renderDialog();

    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await waitFor(() => expect(screen.getByRole("button", { name: GUARDED.hide })).toHaveFocus());

    await userEvent.click(screen.getByRole("button", { name: GUARDED.hide }));
    await waitFor(() => expect(screen.getByRole("button", { name: GUARDED.reveal })).toHaveFocus());
  });

  it("keeps guarding an event reached through a relation", async () => {
    respondByEventId({
      "event-1": makeTimelineEventDetailView({
        id: "event-1",
        relations: linkedTo("event-2", "Прихована подія"),
        title: "Відкрита подія",
      }),
      "event-2": makeTimelineEventDetailView({
        id: "event-2",
        isSpoiler: true,
        title: "Справжня назва",
      }),
    });

    renderDialog();

    await userEvent.click(await screen.findByRole("button", { name: /Прихована подія/ }));

    expect(await screen.findByRole("dialog", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.getAllByText(HIDDEN)).toHaveLength(2);
    expect(screen.queryByText("Справжня назва")).not.toBeInTheDocument();
  });

  it("guards an event that lies beyond the reading position", async () => {
    respondWith(
      makeTimelineEventDetailView({ id: "event-1", pageNumber: 300, title: "Майбутня подія" }),
    );

    renderDialog({ guard: guardOf(READING_AT_100) });

    expect(await screen.findByRole("dialog", { name: GUARDED.future })).toBeInTheDocument();
    expect(screen.getAllByText(GUARDED.future)).toHaveLength(2);
    expect(screen.queryByText("Майбутня подія")).not.toBeInTheDocument();
  });

  it.each<[string, TimelineReader, Partial<TimelineEventPreview>]>([
    ["marked as a spoiler", FINISHED_READER, { isSpoiler: true }],
    ["beyond the reading position", READING_AT_100, { pageNumber: 300 }],
  ])("omits a related event %s without hinting at it", async (_case, reader, target) => {
    respondWith(
      makeTimelineEventDetailView({
        pageNumber: 50,
        relations: {
          incoming: [],
          outgoing: [
            makeTimelineEventRelationEntry({
              event: makeTimelineEventPreview({
                id: "target",
                title: "Прихована назва",
                ...target,
              }),
            }),
          ],
        },
        title: "Відкрита подія",
      }),
    );

    renderDialog({ guard: guardOf(reader) });

    expect(await screen.findByRole("heading", { name: "Відкрита подія" })).toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.detail.related)).not.toBeInTheDocument();
    expect(screen.queryByText(HIDDEN)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Прихована назва");
  });

  it("omits the resolver and the resolved badge while the resolver is protected", async () => {
    respondWith(
      makeTimelineEventDetailView({
        resolvedBy: makeTimelineEventPreview({
          id: "resolver",
          isSpoiler: true,
          title: "Викриття зрадника",
        }),
        resolvedByEventId: "resolver",
        resolvedByGuard: {
          bookId: "book-1",
          isSpoiler: true,
          pageNumber: null,
          timelineId: "line-1",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        threadStatus: "resolved",
        title: "Хто вбив старосту",
      }),
    );

    renderDialog();

    expect(await screen.findByRole("heading", { name: "Хто вбив старосту" })).toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.thread.resolvedBy)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.thread.resolved)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Викриття зрадника");
  });

  it("omits a closed thread the reader may not see", async () => {
    respondWith(
      makeTimelineEventDetailView({
        resolves: [
          makeTimelineEventPreview({ id: "open-1", isSpoiler: true, title: "Хто вбив старосту" }),
        ],
        title: "Викриття зрадника",
      }),
    );

    renderDialog();

    expect(await screen.findByRole("heading", { name: "Викриття зрадника" })).toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.detail.resolves)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Хто вбив старосту");
  });
});

describe("EventDetailDialog navigation stack", () => {
  function respondWithChain() {
    respondByEventId({
      "event-1": makeTimelineEventDetailView({
        id: "event-1",
        relations: linkedTo("event-2", "Подія Б"),
        title: "Подія А",
      }),
      "event-2": makeTimelineEventDetailView({
        id: "event-2",
        relations: linkedTo("event-3", "Подія В"),
        title: "Подія Б",
      }),
      "event-3": makeTimelineEventDetailView({ id: "event-3", title: "Подія В" }),
    });
  }

  it("walks forward through relations and back again", async () => {
    respondWithChain();

    renderDialog();

    expect(await screen.findByText("Подія А")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Назад" })).not.toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: /Подія Б/ }));
    expect(await screen.findByRole("heading", { name: "Подія Б" })).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: /Подія В/ }));
    expect(await screen.findByRole("heading", { name: "Подія В" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(await screen.findByRole("heading", { name: "Подія Б" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Назад" }));
    expect(await screen.findByRole("heading", { name: "Подія А" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Назад" })).not.toBeInTheDocument();
  });

  it("edits the event currently on the stack, not the one the dialog opened with", async () => {
    const onEdit = vi.fn();
    respondWithChain();

    renderDialog({ onEdit });

    await userEvent.click(await screen.findByRole("button", { name: /Подія Б/ }));
    await screen.findByRole("heading", { name: "Подія Б" });
    await userEvent.click(screen.getByRole("button", { name: "Редагувати" }));

    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "event-2" }));
  });

  it("deletes the event currently on the stack", async () => {
    const onDelete = vi.fn();
    respondWithChain();

    renderDialog({ onDelete });

    await userEvent.click(await screen.findByRole("button", { name: /Подія Б/ }));
    await screen.findByRole("heading", { name: "Подія Б" });
    await userEvent.click(screen.getByRole("button", { name: "Видалити" }));

    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "event-2" }));
  });
});

describe("EventDetailDialog move", () => {
  const MAIN_LINE = makeTimelineView({ id: "line-1", isDefault: true, name: "Основна лінія" });
  const SIDE_LINE = makeTimelineView({ id: "line-2", isDefault: false, name: "Друга лінія" });

  beforeEach(() => {
    respondWith(
      makeTimelineEventDetailView({ id: "event-1", timelineId: "line-1", title: "Подія А" }),
    );
  });

  it("moves the shown event to another timeline", async () => {
    const onMove = vi.fn();

    renderDialog({ onMove, timelines: [MAIN_LINE, SIDE_LINE] });

    await userEvent.click(
      await screen.findByRole("button", { name: messages.timeline.actions.moveToLine }),
    );

    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ id: "event-1" }));
  });

  it("offers no move when the event already sits on the only timeline", async () => {
    renderDialog({ timelines: [MAIN_LINE] });

    expect(await screen.findByRole("heading", { name: "Подія А" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.timeline.actions.moveToLine }),
    ).not.toBeInTheDocument();
  });
});
