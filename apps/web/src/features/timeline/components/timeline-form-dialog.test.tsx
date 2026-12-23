import "@testing-library/jest-dom/vitest";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeTimelineListView, makeTimelineView } from "../model/timeline.fixtures";
import { TimelineFormDialog } from "./timeline-form-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mountDialog(props: Partial<Parameters<typeof TimelineFormDialog>[0]> = {}) {
  const resolved = {
    bookId: "book-1",
    onClose: vi.fn(),
    timelines: [makeTimelineView({ colorKey: "parchment", id: "line-1" })],
    ...props,
  };
  renderWithProviders(<TimelineFormDialog {...resolved} />);
  return resolved;
}

function mutationBody(method: "PATCH" | "POST") {
  const call = fetchMock.mock.calls.find(
    ([, init]) => (init?.method ?? "GET").toUpperCase() === method,
  );
  if (call === undefined) throw new Error(`no ${method} captured`);
  return JSON.parse(String(call[1]?.body)) as Record<string, unknown>;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(makeTimelineView())));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("TimelineFormDialog", () => {
  it("creates a line with the deterministic next free palette color", async () => {
    mountDialog({
      timelines: [
        makeTimelineView({ colorKey: "parchment", id: "line-1" }),
        makeTimelineView({ colorKey: "terracotta", id: "line-2" }),
      ],
    });

    expect(await screen.findByRole("radio", { checked: true })).toHaveAttribute(
      "aria-label",
      "Медовий",
    );

    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    await waitFor(() => expect(mutationBody("POST").colorKey).toBe("honey"));
    expect(mutationBody("POST").name).toBe("Спогади");
    expect(mutationBody("POST").description).toBeNull();
  });

  it("keeps a manually chosen create color instead of recalculating it", async () => {
    mountDialog();

    await userEvent.click(await screen.findByRole("radio", { name: "Лісовий" }));
    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Паралельний сюжет");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    await waitFor(() => expect(mutationBody("POST").colorKey).toBe("forest"));
  });

  it("offers exactly the eight canonical colors and no empty option", async () => {
    mountDialog();

    const radios = await screen.findAllByRole("radio");
    expect(radios).toHaveLength(8);
    expect(radios.map((radio) => radio.getAttribute("aria-label"))).toEqual([
      "Пергамент",
      "Теракота",
      "Медовий",
      "Шавлія",
      "Лісовий",
      "Небесний",
      "Лаванда",
      "Пудрова троянда",
    ]);
    expect(screen.queryByRole("radio", { name: "Без кольору" })).not.toBeInTheDocument();
  });

  it("moves the color selection with the arrow, Home and End keys", async () => {
    mountDialog({ timelines: [] });

    const first = await screen.findByRole("radio", { name: "Пергамент" });
    expect(first).toHaveAttribute("aria-checked", "true");
    first.focus();

    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Теракота" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Теракота" })).toHaveFocus();

    await userEvent.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Пудрова троянда" })).toHaveFocus();

    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "Пергамент" })).toHaveFocus();

    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Пудрова троянда" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("previews the marker with the typed name and falls back to the placeholder", async () => {
    mountDialog();

    expect(await screen.findByText("Напр. Основна сюжетна лінія")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");

    expect(screen.getByText("Спогади")).toBeInTheDocument();
  });

  it("edits an existing line and submits Зберегти зміни", async () => {
    const timeline = makeTimelineView({
      colorKey: "lavender",
      description: "Старий опис",
      id: "line-9",
      name: "Стара назва",
    });
    const props = mountDialog({ timeline, timelines: [timeline] });

    expect(await screen.findByRole("radio", { checked: true })).toHaveAttribute(
      "aria-label",
      "Лаванда",
    );

    const nameInput = screen.getByLabelText(/Назва лінії/);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Нова назва");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(mutationBody("PATCH")).toEqual({ name: "Нова назва" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it("does not offer to save an unchanged line and says why", async () => {
    const timeline = makeTimelineView({ id: "line-9" });
    mountDialog({ timeline, timelines: [timeline] });

    const save = screen.getByRole("button", { name: messages.common.form.save });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(messages.common.form.noChanges);
  });

  it("closes after an unknown answer once the stored line matches the edit", async () => {
    const timeline = makeTimelineView({ id: "line-9", name: "Стара назва" });
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        init?.method === "PATCH"
          ? jsonResponse({ message: "boom" }, 500)
          : jsonResponse(
              makeTimelineListView({ timelines: [{ ...timeline, name: "Нова назва" }] }),
            ),
      ),
    );
    const props = mountDialog({ timeline, timelines: [timeline] });

    const nameInput = screen.getByLabelText(/Назва лінії/);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Нова назва");
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(props.onClose).toHaveBeenCalledOnce());
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
  });

  it("sends no second save while the result of an edit is unknown", async () => {
    const timeline = makeTimelineView({ id: "line-9", name: "Стара назва" });
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        init?.method === "PATCH"
          ? jsonResponse({ message: "boom" }, 500)
          : jsonResponse(makeTimelineListView({ timelines: [timeline] })),
      ),
    );
    const props = mountDialog({ timeline, timelines: [timeline] });

    const nameInput = screen.getByLabelText(/Назва лінії/);
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Нова назва");
    const save = screen.getByRole("button", { name: messages.common.form.save });
    await userEvent.click(save);
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    expect(save).toBeDisabled();
    await userEvent.type(nameInput, "{Enter}");
    await userEvent.click(check);

    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method !== "PATCH")).toHaveLength(2),
    );
    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(nameInput).toHaveValue("Нова назва");
    expect(save).toBeDisabled();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("cannot be closed while the line is being saved", async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const props = mountDialog();

    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled(),
    );
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("returns to the parent on cancel", async () => {
    const props = mountDialog();

    await userEvent.click(await screen.findByRole("button", { name: "Скасувати" }));

    expect(props.onClose).toHaveBeenCalled();
  });

  it("shows a duplicate-name error inline, focuses the name and keeps the values", async () => {
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        (init?.method ?? "GET").toUpperCase() === "POST"
          ? jsonResponse({ code: "timeline_duplicate_name", message: "duplicate" }, 409)
          : jsonResponse(makeTimelineView()),
      ),
    );

    const props = mountDialog();

    await userEvent.click(await screen.findByRole("radio", { name: "Небесний" }));
    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Основна лінія");
    await userEvent.type(screen.getByLabelText(/Опис/), "Текст");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    expect(await screen.findByText("Лінія з такою назвою вже існує")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Назва лінії/)).toHaveFocus());
    expect(screen.getByLabelText(/Назва лінії/)).toHaveValue("Основна лінія");
    expect(screen.getByLabelText(/Опис/)).toHaveValue("Текст");
    expect(screen.getByRole("radio", { name: "Небесний" })).toHaveAttribute("aria-checked", "true");
    expect(props.onClose).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("keeps the values and does not repeat a creation whose result is unknown", async () => {
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        (init?.method ?? "GET").toUpperCase() === "POST"
          ? jsonResponse({ message: "boom" }, 500)
          : jsonResponse(makeTimelineView()),
      ),
    );

    const props = mountDialog();

    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Створити лінію" })).toBeDisabled();
    expect(screen.getByLabelText(/Назва лінії/)).toHaveValue("Спогади");
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("shows the generic error instead of a duplicate name on a 409 without the duplicate code", async () => {
    fetchMock.mockImplementation((_input, init) =>
      Promise.resolve(
        (init?.method ?? "GET").toUpperCase() === "POST"
          ? jsonResponse({ message: "conflict" }, 409)
          : jsonResponse(makeTimelineView()),
      ),
    );

    mountDialog();

    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    expect(await screen.findByText(messages.common.form.errors.fallback)).toBeInTheDocument();
    expect(screen.queryByText("Лінія з такою назвою вже існує")).not.toBeInTheDocument();
  });

  it("requires a name before submitting", async () => {
    mountDialog();

    await userEvent.click(await screen.findByRole("button", { name: "Створити лінію" }));

    expect(await screen.findByText("Введи назву лінії")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });
});
