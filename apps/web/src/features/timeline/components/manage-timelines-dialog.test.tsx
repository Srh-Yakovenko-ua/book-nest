import "@testing-library/jest-dom/vitest";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { TimelineProjection } from "../model/timeline-projection";

import { makeTimelineListView, makeTimelineView } from "../model/timeline.fixtures";
import { ManageTimelinesDialog } from "./manage-timelines-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const DEFAULT_LINE = makeTimelineView({
  eventsCount: 4,
  id: "line-1",
  name: "Основна лінія",
  position: 0,
});

const SECOND_LINE = makeTimelineView({
  eventsCount: 0,
  id: "line-2",
  isDefault: false,
  name: "Флешбеки",
  position: 1,
});

const LINES = [DEFAULT_LINE, SECOND_LINE];

const THIRD_LINE = makeTimelineView({
  eventsCount: 0,
  id: "line-3",
  isDefault: false,
  name: "Спогади",
  position: 2,
});

const MOVED_AT = "2026-03-02T10:00:00.000Z";

const AFTER_FIRST_MOVE = makeTimelineListView({
  timelines: [
    DEFAULT_LINE,
    { ...THIRD_LINE, position: 1, updatedAt: MOVED_AT },
    { ...SECOND_LINE, position: 2, updatedAt: MOVED_AT },
  ],
});

const REORDER_REQUEST = z.object({ expectedUpdatedAt: z.string() });

const READER_PROJECTION: TimelineProjection = {
  bulk: null,
  reader: { currentPage: 120, pagesCount: 320, readingStatus: "reading" },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).endsWith("/books/book-1/timelines") &&
      (init?.method ?? "GET").toUpperCase() === "GET",
  );
}

function mountDialog(handlers: Partial<Parameters<typeof ManageTimelinesDialog>[0]> = {}) {
  const props = {
    bookId: "book-1",
    onClose: vi.fn(),
    onCreate: vi.fn(),
    onDelete: vi.fn(),
    onEdit: vi.fn(),
    projection: READER_PROJECTION,
    ...handlers,
  };
  renderWithProviders(<ManageTimelinesDialog {...props} />);
  return props;
}

async function openRowMenu(name: string) {
  await userEvent.click(await screen.findByRole("button", { name: `Дії лінії «${name}»` }));
  return screen.findByRole("menu");
}

function reorderCalls() {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes("/timelines/reorder"));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES }))),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ManageTimelinesDialog", () => {
  it("shows skeleton rows while the list is loading", () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));

    mountDialog();

    expect(screen.getByRole("status", { name: "Завантаження часових ліній" })).toBeInTheDocument();
  });

  it("offers an inline retry on a load error and keeps the dismiss control usable", async () => {
    let call = 0;
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        call++ === 0
          ? jsonResponse({ message: "boom" }, 500)
          : jsonResponse(makeTimelineListView({ timelines: LINES })),
      ),
    );

    const props = mountDialog();

    await userEvent.click(await screen.findByRole("button", { name: "Повторити" }));
    expect(await screen.findByText("Основна лінія")).toBeInTheDocument();

    await userEvent.click(
      within(screen.getByRole("dialog", { name: "Керування лініями" })).getByRole("button", {
        name: "Закрити",
      }),
    );
    expect(props.onClose).toHaveBeenCalled();
  });

  it("falls back to the anomaly empty state with a create action", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeTimelineListView({ timelines: [] }))),
    );

    const props = mountDialog();

    expect(await screen.findByText("Часові лінії ще не створені")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Нова часова лінія" }));
    expect(props.onCreate).toHaveBeenCalled();
  });

  it("lists the lines with a count, event counts and the neutral default badge", async () => {
    mountDialog();

    expect(await screen.findByText("2 часові лінії")).toBeInTheDocument();
    expect(screen.getByText("4 події")).toBeInTheDocument();
    expect(screen.getByText("0 подій")).toBeInTheDocument();
    expect(screen.getByText("Основна")).toBeInTheDocument();
  });

  it("disables the edge reorder controls", async () => {
    mountDialog();

    expect(
      await screen.findByRole("button", { name: "Перемістити «Основна лінія» вище" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Основна лінія» нижче" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» вище" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» нижче" })).toBeDisabled();
  });

  it("disables both reorder controls for a single line", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeTimelineListView({ timelines: [DEFAULT_LINE] }))),
    );

    mountDialog();

    expect(
      await screen.findByRole("button", { name: "Перемістити «Основна лінія» вище" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Перемістити «Основна лінія» нижче" }),
    ).toBeDisabled();
  });

  it("refetches the canonical list and warns on a reorder conflict", async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input).includes("/timelines/reorder")) {
        return Promise.resolve(
          jsonResponse({ code: "timeline_reorder_conflict", message: "conflict" }, 409),
        );
      }
      return Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES })));
    });

    mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: "Перемістити «Флешбеки» вище" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Порядок уже змінився. Онови сторінку та спробуй ще раз.",
      ),
    );
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(1));
  });

  it("toasts the generic line error instead of a conflict on a 409 without the conflict code", async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input).includes("/timelines/reorder")) {
        return Promise.resolve(jsonResponse({ message: "conflict" }, 409));
      }
      return Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES })));
    });

    mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: "Перемістити «Флешбеки» вище" }),
    );

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Не вдалося змінити лінію"));
    expect(toast.error).not.toHaveBeenCalledWith(
      "Порядок уже змінився. Онови сторінку та спробуй ще раз.",
    );
  });

  it("offers neither Make default nor delete on the default line", async () => {
    mountDialog();

    await screen.findByText("Основна лінія");
    const menu = await openRowMenu("Основна лінія");

    expect(within(menu).getByRole("menuitem", { name: "Редагувати" })).toBeInTheDocument();
    expect(
      within(menu).queryByRole("menuitem", { name: "Зробити основною" }),
    ).not.toBeInTheDocument();
    expect(
      within(menu).queryByRole("menuitem", { name: "Видалити лінію" }),
    ).not.toBeInTheDocument();
  });

  it("promotes a non-default line without a confirmation step", async () => {
    mountDialog();

    await screen.findByText("Флешбеки");
    const menu = await openRowMenu("Флешбеки");
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Зробити основною" }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes("/timelines/line-2/set-default")),
      ).toBe(true),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Основну лінію змінено"));
  });

  it("hands edit and delete of a non-default line back to the parent", async () => {
    const props = mountDialog();

    await screen.findByText("Флешбеки");
    await userEvent.click(
      within(await openRowMenu("Флешбеки")).getByRole("menuitem", { name: "Редагувати" }),
    );
    expect(props.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "line-2" }));

    await userEvent.click(
      within(await openRowMenu("Флешбеки")).getByRole("menuitem", { name: "Видалити лінію" }),
    );
    expect(props.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "line-2" }));
  });

  it("closes from the dialog dismiss control", async () => {
    const props = mountDialog();

    const dialog = await screen.findByRole("dialog", { name: "Керування лініями" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Закрити" }));

    expect(props.onClose).toHaveBeenCalled();
  });
});

describe("ManageTimelinesDialog with a pending line mutation", () => {
  it("locks reordering, creation and line actions while a reorder is pending", async () => {
    fetchMock.mockImplementation((input) =>
      String(input).includes("/timelines/reorder")
        ? new Promise<Response>(() => {})
        : Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES }))),
    );

    const props = mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: "Перемістити «Флешбеки» вище" }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Перемістити «Основна лінія» нижче" }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Перемістити «Основна лінія» вище" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» вище" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» нижче" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Нова часова лінія" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Дії лінії «Флешбеки»" })).toBeEnabled();
    const close = within(screen.getByRole("dialog", { name: "Керування лініями" })).getByRole(
      "button",
      { name: "Закрити" },
    );
    expect(close).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(props.onClose).not.toHaveBeenCalled();

    const menu = await openRowMenu("Флешбеки");
    for (const name of ["Редагувати", "Зробити основною", "Видалити лінію"]) {
      const item = within(menu).getByRole("menuitem", { name });
      expect(item).toHaveAttribute("data-disabled");
      await userEvent.click(item);
    }

    expect(props.onEdit).not.toHaveBeenCalled();
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes("/timelines/reorder")),
    ).toHaveLength(1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/set-default"))).toBe(false);
  });

  it("re-enables the controls under the edge rules once the reorder settles", async () => {
    let settleReorder: (response: Response) => void = () => undefined;
    const pendingReorder = new Promise<Response>((resolve) => {
      settleReorder = resolve;
    });
    let reorderRequests = 0;
    fetchMock.mockImplementation((input) => {
      if (!String(input).includes("/timelines/reorder")) {
        return Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES })));
      }
      reorderRequests += 1;
      return reorderRequests === 1
        ? pendingReorder
        : Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES })));
    });

    mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: "Перемістити «Флешбеки» вище" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Нова часова лінія" })).toBeDisabled(),
    );

    settleReorder(jsonResponse(makeTimelineListView({ timelines: LINES })));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Нова часова лінія" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Перемістити «Основна лінія» вище" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Основна лінія» нижче" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» вище" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» нижче" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Перемістити «Флешбеки» вище" }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([url]) => String(url).includes("/timelines/reorder")),
      ).toHaveLength(2),
    );
  });

  it("locks reordering, creation and editing while a line is being promoted", async () => {
    fetchMock.mockImplementation((input) =>
      String(input).includes("/timelines/line-2/set-default")
        ? new Promise<Response>(() => {})
        : Promise.resolve(jsonResponse(makeTimelineListView({ timelines: LINES }))),
    );

    const props = mountDialog();

    await screen.findByText("Флешбеки");
    await userEvent.click(
      within(await openRowMenu("Флешбеки")).getByRole("menuitem", { name: "Зробити основною" }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Перемістити «Основна лінія» нижче" }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Перемістити «Основна лінія» вище" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» вище" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Перемістити «Флешбеки» нижче" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Нова часова лінія" })).toBeDisabled();

    const edit = within(await openRowMenu("Основна лінія")).getByRole("menuitem", {
      name: "Редагувати",
    });
    expect(edit).toHaveAttribute("data-disabled");
    await userEvent.click(edit);

    expect(props.onEdit).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes("/timelines/line-2/set-default")),
    ).toHaveLength(1);
  });
});

describe("ManageTimelinesDialog neighbours of a moved line", () => {
  it.each([
    {
      line: DEFAULT_LINE,
      neighbours: { afterTimelineId: "line-2", beforeTimelineId: "line-3" },
    },
    { line: SECOND_LINE, neighbours: { afterTimelineId: "line-3" } },
  ])("sends every line next to the target slot when «$line.name» moves down", async (move) => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(makeTimelineListView({ timelines: [...LINES, THIRD_LINE] }))),
    );
    mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: `Перемістити «${move.line.name}» нижче` }),
    );

    await waitFor(() => expect(reorderCalls()).toHaveLength(1));
    expect(JSON.parse(String(reorderCalls()[0]?.[1]?.body))).toEqual({
      ...move.neighbours,
      expectedUpdatedAt: move.line.updatedAt,
      timelineId: move.line.id,
    });
  });
});

describe("ManageTimelinesDialog right after a reorder succeeds", () => {
  it("sends the next move with the updatedAt the previous move returned", async () => {
    let serverUpdatedAt = THIRD_LINE.updatedAt;
    let listLoads = 0;
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("/timelines/reorder")) {
        const { expectedUpdatedAt } = REORDER_REQUEST.parse(JSON.parse(String(init?.body)));
        if (expectedUpdatedAt !== serverUpdatedAt) {
          return Promise.resolve(
            jsonResponse({ code: "timeline_reorder_conflict", message: "conflict" }, 409),
          );
        }
        serverUpdatedAt = MOVED_AT;
        return Promise.resolve(jsonResponse(AFTER_FIRST_MOVE));
      }
      listLoads += 1;
      return listLoads === 1
        ? Promise.resolve(jsonResponse(makeTimelineListView({ timelines: [...LINES, THIRD_LINE] })))
        : new Promise<Response>(() => {});
    });

    mountDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: "Перемістити «Спогади» вище" }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Порядок оновлено"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Нова часова лінія" })).toBeEnabled(),
    );

    await userEvent.click(screen.getByRole("button", { name: "Перемістити «Спогади» вище" }));

    await waitFor(() => expect(reorderCalls()).toHaveLength(2));
    const [firstMove, secondMove] = reorderCalls();
    expect(JSON.parse(String(firstMove?.[1]?.body))).toEqual({
      afterTimelineId: "line-1",
      beforeTimelineId: "line-2",
      expectedUpdatedAt: THIRD_LINE.updatedAt,
      timelineId: "line-3",
    });
    expect(JSON.parse(String(secondMove?.[1]?.body))).toEqual({
      beforeTimelineId: "line-1",
      expectedUpdatedAt: MOVED_AT,
      timelineId: "line-3",
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("ManageTimelinesDialog with a line whose metadata is hidden", () => {
  const HIDDEN_LINE = makeTimelineView({
    colorKey: null,
    description: null,
    eventsCount: 2,
    id: "line-2",
    isDefault: false,
    name: null,
    position: 1,
    slot: 2,
  });

  beforeEach(() => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse(makeTimelineListView({ timelines: [DEFAULT_LINE, HIDDEN_LINE] })),
      ),
    );
  });

  it("names the line by its slot in the row and in its control labels", async () => {
    mountDialog();

    expect(await screen.findByText("Часова лінія 2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Перемістити «Часова лінія 2» вище" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Дії лінії «Часова лінія 2»" })).toBeInTheDocument();
  });

  it("disables editing the line and explains why", async () => {
    const props = mountDialog();

    expect(await screen.findByText(messages.timeline.manage.hiddenLineHint)).toBeInTheDocument();
    const edit = within(await openRowMenu("Часова лінія 2")).getByRole("menuitem", {
      name: "Редагувати",
    });
    expect(edit).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(edit);

    expect(props.onEdit).not.toHaveBeenCalled();
  });

  it("drops the revealed line name from every label once the bulk reveal ends", async () => {
    const bulkProjection: TimelineProjection = { ...READER_PROJECTION, bulk: { kind: "all" } };
    const revealedLine = makeTimelineView({ ...HIDDEN_LINE, colorKey: "sky", name: "Флешбеки" });
    fetchMock.mockImplementation((input) =>
      String(input).includes("revealAll=true")
        ? Promise.resolve(
            jsonResponse(makeTimelineListView({ timelines: [DEFAULT_LINE, revealedLine] })),
          )
        : new Promise<Response>(() => {}),
    );
    const handlers = {
      bookId: "book-1",
      onClose: vi.fn(),
      onCreate: vi.fn(),
      onDelete: vi.fn(),
      onEdit: vi.fn(),
    };
    const view = renderWithProviders(
      <ManageTimelinesDialog {...handlers} projection={bulkProjection} />,
    );
    await screen.findByText("Флешбеки");

    view.rerender(<ManageTimelinesDialog {...handlers} projection={READER_PROJECTION} />);

    expect(await screen.findByText("Часова лінія 2")).toBeInTheDocument();
    expect(screen.queryByText("Флешбеки")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Флешбеки/ })).not.toBeInTheDocument();
  });
});
