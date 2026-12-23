import "@testing-library/jest-dom/vitest";
import type { BookChapterUsageView, TimelineLocationUsageView } from "@app/shared";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type { TimelineEditorGuard } from "../model/editor-target-guard";

import {
  makeEventsPage,
  makeReadingPosition,
  makeTimelineEventDetailView,
  makeTimelineEventPreview,
  makeTimelineEventView,
  makeTimelineView,
} from "../model/timeline.fixtures";
import { EventFormDialog } from "./event-form-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const sections = messages.timeline.form.sections;

const FINISHED_EDITOR_GUARD: TimelineEditorGuard = {
  bookId: "book-1",
  progress: { currentPage: null, pagesCount: null, readingStatus: "finished" },
  reader: { currentPage: null, state: "finished" },
};

function bodyOf(call: [string, RequestInit] | undefined) {
  if (call === undefined) throw new Error("no request captured");
  return JSON.parse(String(call[1].body)) as Record<string, unknown>;
}

function callFor(predicate: (url: string, method: string) => boolean) {
  return fetchMock.mock.calls.find(([url, init]) =>
    predicate(String(url), (init?.method ?? "GET").toUpperCase()),
  ) as [string, RequestInit] | undefined;
}

function createCall() {
  return callFor(
    (url, method) => url.includes("/books/book-1/timeline-events") && method === "POST",
  );
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function locationField() {
  return screen.getByLabelText("Локація");
}

function locationsRequests() {
  return fetchMock.mock.calls.filter(([url]) =>
    String(url).includes("/books/book-1/timeline/locations"),
  );
}

function relationCall() {
  return callFor((url, method) => url.includes("/relations") && method === "POST");
}

function relationCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) => String(url).includes("/relations") && init?.method === "POST",
  );
}

function renderForm(props: Partial<Parameters<typeof EventFormDialog>[0]> = {}) {
  renderWithProviders(
    <EventFormDialog
      bookId="book-1"
      createTimelineId="line-1"
      editorGuard={FINISHED_EDITOR_GUARD}
      onOpenChange={vi.fn()}
      open
      pagesCount={null}
      readingPosition={null}
      timelines={[makeTimelineView({ id: "line-1", name: "Основна лінія" })]}
      {...props}
    />,
  );
}

function routeFetch({
  chapters = [],
  detail,
  listItems = [],
  locations = [],
}: {
  chapters?: BookChapterUsageView[];
  detail?: unknown;
  listItems?: ReturnType<typeof makeTimelineEventView>[];
  locations?: TimelineLocationUsageView[];
} = {}) {
  fetchMock.mockImplementation((input, init) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();

    if (url.includes("/books/book-1/chapters")) {
      return Promise.resolve(jsonResponse({ chapters }));
    }
    if (url.includes("/books/book-1/timeline/locations")) {
      return Promise.resolve(jsonResponse({ locations }));
    }
    if (url.includes("/relations") && method === "POST") {
      return Promise.resolve(
        jsonResponse({
          createdAt: "2026-01-01T00:00:00.000Z",
          id: "relation-1",
          relationType: "related",
          sourceEventId: "event-1",
          target: makeTimelineEventPreview({ id: "event-7" }),
          targetEventId: "event-7",
        }),
      );
    }
    if (url.includes("/books/book-1/timeline-events")) {
      if (method === "POST") return Promise.resolve(jsonResponse(makeTimelineEventView()));
      return Promise.resolve(jsonResponse(makeEventsPage(listItems)));
    }
    if (/\/api\/timeline-events\/[^/?]+$/.test(url)) {
      if (method === "PATCH") return Promise.resolve(jsonResponse(makeTimelineEventView()));
      if (detail !== undefined) return Promise.resolve(jsonResponse(detail));
    }
    return Promise.reject(new Error(`unexpected fetch: ${method} ${url}`));
  });
}

function titleField() {
  return screen.getByLabelText(/Назва події/);
}

function toggleSection(name: RegExp) {
  return userEvent.click(screen.getByRole("button", { name }));
}

function updateCall() {
  return callFor(
    (url, method) => /\/api\/timeline-events\/[^/?]+$/.test(url) && method === "PATCH",
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  routeFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EventFormDialog create", () => {
  it("presents an accessible dialog and focuses the title field on open", async () => {
    renderForm();

    expect(screen.getByRole("dialog", { name: "Нова подія" })).toBeInTheDocument();
    await waitFor(() => expect(titleField()).toHaveFocus());
  });

  it("keeps the optional sections collapsed until they are opened", async () => {
    renderForm();

    expect(screen.queryByLabelText("Розділ")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Детальний опис")).not.toBeInTheDocument();

    await toggleSection(/Місце в книзі/);

    expect(screen.getByLabelText("Розділ")).toBeInTheDocument();
  });

  it.each([
    sections.basics.title,
    sections.place.title,
    sections.details.title,
    sections.thread.title,
  ])("heads the «%s» section with a level 3 heading", (title) => {
    renderForm();

    expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
  });

  it("hides the relations section because relations need a saved event", () => {
    renderForm();

    expect(screen.queryByText("Зв’язки з іншими подіями")).not.toBeInTheDocument();
  });

  it("creates an event from the title alone", async () => {
    const onOpenChange = vi.fn();
    renderForm({ onOpenChange });

    await userEvent.type(titleField(), "Геральт приймає замовлення");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    expect(bodyOf(createCall())).toMatchObject({
      isSpoiler: false,
      summary: null,
      timelineId: "line-1",
      title: "Геральт приймає замовлення",
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("sends the spoiler flag when the switch is turned on", async () => {
    renderForm();

    await userEvent.type(titleField(), "Смерть наставника");
    await userEvent.click(screen.getByRole("switch"));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    expect(bodyOf(createCall())).toMatchObject({ isSpoiler: true });
  });

  it("names the spoiler switch after the whole-record mark and explains what it does", () => {
    renderForm();

    const spoilerSwitch = screen.getByRole("switch", { name: messages.timeline.spoiler.flag });
    expect(spoilerSwitch).not.toBeChecked();
    expect(spoilerSwitch).toHaveAccessibleDescription(messages.timeline.spoiler.help);
  });

  it("warns under an empty page that the position cannot be compared", async () => {
    renderForm();

    await toggleSection(/Місце в книзі/);

    expect(screen.getByLabelText("Сторінка")).toHaveAccessibleDescription(
      expect.stringContaining(messages.timeline.form.markerWarning),
    );
    expect(screen.getByText(messages.timeline.form.markerConsequence)).toBeInTheDocument();
  });

  it("normalizes the chapter to the spelling the book already uses", async () => {
    routeFetch({ chapters: [{ chapter: "Розділ 1", count: 7 }] });
    renderForm();

    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Розділ"), "розділ 1");
    await userEvent.click(
      await screen.findByRole("option", { name: "Розділ 1 використано 7 разів" }),
    );

    expect(screen.getByLabelText("Розділ")).toHaveValue("Розділ 1");
  });

  it("opens the place section with the current reading page already filled in", () => {
    renderForm({ readingPosition: makeReadingPosition({ currentPage: 42, positionKnown: true }) });

    expect(screen.getByLabelText("Сторінка")).toHaveValue(42);
  });

  it("keeps a cleared prefilled page empty and creates the event without a page", async () => {
    renderForm({
      pagesCount: 500,
      readingPosition: makeReadingPosition({ currentPage: 500, positionKnown: true }),
    });
    const pageInput = screen.getByLabelText("Сторінка");
    expect(pageInput).toHaveValue(500);

    await userEvent.clear(pageInput);
    expect(pageInput).toHaveDisplayValue("");

    await userEvent.type(titleField(), "Подія без сторінки");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    expect(bodyOf(createCall())).toMatchObject({ pageNumber: null, title: "Подія без сторінки" });
  });

  it("rejects a page beyond the known book length and links the error to the field", async () => {
    renderForm({ pagesCount: 100 });

    await userEvent.type(titleField(), "Помилкова сторінка");
    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Сторінка"), "150");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    const error = await screen.findByText("Не більше 100 сторінок у книзі");
    expect(error).toHaveAttribute("id", "event-page-error");
    expect(screen.getByLabelText("Сторінка")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Сторінка")).toHaveAttribute(
      "aria-describedby",
      "event-page-error",
    );
    expect(createCall()).toBeUndefined();
  });

  it("asks for confirmation before discarding unsaved edits", async () => {
    renderForm();

    await userEvent.type(titleField(), "Незбережене");
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));

    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      messages.common.discardChanges.title,
    );
  });

  it("keeps the form and does not repeat a creation whose result is unknown", async () => {
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("/timeline-events") && init?.method === "POST") {
        return Promise.resolve(jsonResponse({ message: "boom" }, 500));
      }
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    });
    const onOpenChange = vi.fn();
    renderForm({ onOpenChange });

    await userEvent.type(titleField(), "Помилкова подія");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Зберегти подію" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Зберегти й додати ще" })).toBeDisabled();
    expect(titleField()).toHaveValue("Помилкова подія");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("opens the collapsed section that holds an error and focuses the field", async () => {
    renderForm({ pagesCount: 100 });
    await userEvent.type(titleField(), "Помилкова сторінка");
    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Сторінка"), "150");
    await toggleSection(/Місце в книзі/);
    expect(screen.queryByLabelText("Сторінка")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    const pageInput = await screen.findByLabelText("Сторінка");
    await waitFor(() => expect(pageInput).toHaveFocus());
    expect(pageInput).toBeInvalid();
    expect(createCall()).toBeUndefined();
  });

  it("opens the collapsed section for a field the server refused and keeps the text", async () => {
    fetchMock.mockImplementation((input, init) => {
      if (init?.method === "POST") {
        return Promise.resolve(
          jsonResponse({ code: "timeline_page_exceeds_book", message: "page" }, 422),
        );
      }
      if (String(input).includes("/chapters")) {
        return Promise.resolve(jsonResponse({ chapters: [] }));
      }
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    });
    renderForm();
    await userEvent.type(titleField(), "Помилкова сторінка");
    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Сторінка"), "150");
    await toggleSection(/Місце в книзі/);

    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    const pageInput = await screen.findByLabelText("Сторінка");
    await waitFor(() => expect(pageInput).toHaveFocus());
    expect(pageInput).toHaveValue(150);
    expect(screen.getByText(messages.common.form.errors.invalidValue)).toBeInTheDocument();
    expect(titleField()).toHaveValue("Помилкова сторінка");
  });

  it("ignores Escape without offering to discard while saving and closes once saved", async () => {
    const saving = deferredResponse();
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("/timeline-events") && init?.method === "POST") {
        return saving.promise;
      }
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    });
    const onOpenChange = vi.fn();
    renderForm({ onOpenChange });

    await userEvent.type(titleField(), "Геральт приймає замовлення");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled());

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Нова подія" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    saving.resolve(jsonResponse(makeTimelineEventView()));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Подію додано"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("clears the form for another entry after save-and-add-another", async () => {
    const onOpenChange = vi.fn();
    renderForm({ onOpenChange });

    await userEvent.type(titleField(), "Перша подія");
    await userEvent.click(screen.getByRole("switch"));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти й додати ще" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    await waitFor(() => expect(titleField()).toHaveValue(""));
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps the place in the book for the next entry after save-and-add-another", async () => {
    renderForm();

    await userEvent.type(titleField(), "Перша подія");
    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Сторінка"), "128");
    await userEvent.type(screen.getByLabelText("Розділ"), "Розділ 7");
    await userEvent.type(screen.getByLabelText("Внутрішньосюжетний час"), "Друга ніч");
    await toggleSection(/Деталі події/);
    await userEvent.type(screen.getByLabelText("Локація"), "Каер Морен");
    await toggleSection(/Деталі події/);
    expect(screen.queryByLabelText("Локація")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Зберегти й додати ще" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    await waitFor(() => expect(titleField()).toHaveValue(""));

    expect(screen.getByLabelText("Розділ")).toHaveValue("Розділ 7");
    expect(screen.getByLabelText("Сторінка")).toHaveValue(128);
    expect(screen.getByLabelText("Внутрішньосюжетний час")).toHaveValue("Друга ніч");
    expect(screen.getByLabelText("Локація")).toHaveValue("Каер Морен");
  });

  it("leaves the details section collapsed after save-and-add-another without a location", async () => {
    renderForm();

    await userEvent.type(titleField(), "Перша подія");
    await toggleSection(/Місце в книзі/);
    await userEvent.type(screen.getByLabelText("Розділ"), "Розділ 7");

    await userEvent.click(screen.getByRole("button", { name: "Зберегти й додати ще" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    await waitFor(() => expect(titleField()).toHaveValue(""));

    expect(screen.getByLabelText("Розділ")).toHaveValue("Розділ 7");
    expect(screen.queryByLabelText("Локація")).not.toBeInTheDocument();
  });
});

describe("EventFormDialog edit", () => {
  const editedEvent = makeTimelineEventView({
    id: "event-1",
    isSpoiler: true,
    resolvedByEventId: "event-9",
    threadStatus: "resolved",
    title: "Зникнення Йеннефер",
  });

  function renderEdit(shownEvent = editedEvent) {
    routeFetch({
      detail: makeTimelineEventDetailView({
        ...shownEvent,
        resolvedBy: makeTimelineEventPreview({ id: "event-9", title: "Викриття зрадника" }),
      }),
      listItems: [makeTimelineEventView({ id: "event-7", title: "Пророцтво відьми" })],
    });
    renderForm({ event: shownEvent });
  }

  it("shows the saved values and the edit-only footer", async () => {
    renderEdit();

    expect(titleField()).toHaveValue("Зникнення Йеннефер");
    expect(screen.getByRole("switch")).toBeChecked();
    expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Зберегти й додати ще" })).not.toBeInTheDocument();
    expect(await screen.findByText("Викриття зрадника")).toBeInTheDocument();
  });

  it("keeps a protected resolving event generic until the reader reveals it", async () => {
    routeFetch({
      detail: makeTimelineEventDetailView({
        ...editedEvent,
        resolvedBy: makeTimelineEventPreview({
          id: "event-9",
          isSpoiler: true,
          title: "Викриття зрадника",
        }),
      }),
    });
    renderForm({ event: editedEvent });

    expect(await screen.findByText(messages.common.spoiler.hidden)).toBeInTheDocument();
    expect(screen.queryByText("Викриття зрадника")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: messages.timeline.form.revealLinked }),
    );

    expect(screen.getByText("Викриття зрадника")).toBeInTheDocument();
  });

  it("presents the timeline as read-only information", () => {
    renderEdit();

    expect(screen.queryByRole("combobox", { name: "Часова лінія" })).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Щоб перенести подію до іншої хронології, скористайся дією «Перенести до іншої хронології».",
      ),
    ).toBeInTheDocument();
  });

  it("drops the resolving event when the thread goes back to open", async () => {
    renderEdit();
    expect(await screen.findByText("Викриття зрадника")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Відкрите" }));
    await userEvent.click(screen.getByRole("radio", { name: "Розв’язано" }));

    expect(screen.queryByText("Викриття зрадника")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Пошук події-розв’язки")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(bodyOf(updateCall())).toEqual({ resolvedByEventId: null });
  });

  it("drops the resolving event when the thread is removed entirely", async () => {
    renderEdit();
    expect(await screen.findByText("Викриття зрадника")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Немає" }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(bodyOf(updateCall())).toEqual({ resolvedByEventId: null, threadStatus: null });
  });

  it("keeps a cleared saved page empty and patches the event without a page", async () => {
    const pagedEvent = makeTimelineEventView({ id: "event-1", pageNumber: 120 });
    routeFetch({ detail: makeTimelineEventDetailView(pagedEvent) });
    renderForm({ event: pagedEvent });
    const pageInput = screen.getByLabelText("Сторінка");
    expect(pageInput).toHaveValue(120);

    await userEvent.clear(pageInput);
    expect(pageInput).toHaveDisplayValue("");

    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(bodyOf(updateCall())).toEqual({ pageNumber: null });
  });

  it("explains that there is nothing to save, then sends only the changed field", async () => {
    renderEdit();
    const save = screen.getByRole("button", { name: messages.common.form.save });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(messages.common.form.noChanges);

    await userEvent.clear(titleField());
    await userEvent.type(titleField(), "Повернення Йеннефер");
    await userEvent.click(save);

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(bodyOf(updateCall())).toEqual({ title: "Повернення Йеннефер" });
  });

  async function chooseRelationTarget() {
    await toggleSection(/Зв’язки з іншими подіями/);
    await userEvent.click(await screen.findByRole("radio", { name: /Пророцтво відьми/ }));
  }

  function addRelationButton() {
    return screen.getByRole("button", { name: messages.timeline.form.relationAdd });
  }

  it("keeps a chosen relation target as a draft until it is added", async () => {
    renderEdit();
    await toggleSection(/Зв’язки з іншими подіями/);
    expect(addRelationButton()).toBeDisabled();

    await userEvent.click(await screen.findByRole("radio", { name: /Пророцтво відьми/ }));

    expect(screen.getByText("Пророцтво відьми")).toBeInTheDocument();
    expect(addRelationButton()).toBeEnabled();
    expect(relationCalls()).toHaveLength(0);
  });

  it("keeps the relation type with the chosen target while the section is collapsed", async () => {
    renderEdit();
    await chooseRelationTarget();
    const typeName = messages.timeline.relationType.foreshadows;
    await userEvent.click(screen.getByRole("radio", { name: typeName }));

    await toggleSection(/Зв’язки з іншими подіями/);
    await toggleSection(/Зв’язки з іншими подіями/);

    expect(screen.getByRole("radio", { name: typeName })).toBeChecked();
    expect(addRelationButton()).toBeEnabled();
  });

  it("blocks saving the event until the chosen relation target is added or cleared", async () => {
    renderEdit({ ...editedEvent, resolvedByEventId: null, threadStatus: null });
    await chooseRelationTarget();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    expect(screen.getByText(messages.timeline.form.relationDraftPending)).toBeInTheDocument();
    expect(addRelationButton()).toHaveFocus();
    expect(addRelationButton()).toHaveAccessibleDescription(
      messages.timeline.form.relationDraftPending,
    );
    expect(updateCall()).toBeUndefined();

    await userEvent.click(
      screen.getByRole("button", { name: messages.timeline.form.resolvedByClear }),
    );
    await userEvent.type(titleField(), " знову");
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(relationCalls()).toHaveLength(0);
  });

  it("asks before closing with a relation target that was not added", async () => {
    renderEdit();
    await chooseRelationTarget();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByText(messages.common.discardChanges.title)).toBeInTheDocument();
  });

  it("adds one relation on a double click and returns to the empty picker", async () => {
    renderEdit();
    await chooseRelationTarget();

    await userEvent.dblClick(addRelationButton());

    await screen.findByRole("textbox", {
      name: messages.timeline.form.relationTargetPlaceholder,
    });
    expect(relationCalls()).toHaveLength(1);
    expect(addRelationButton()).toBeDisabled();
  });

  it("clears the added target even when the section is collapsed before the answer", async () => {
    renderEdit();
    const respond = fetchMock.getMockImplementation();
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes("/relations")) await released;
      if (respond === undefined) throw new Error("no route");
      return respond(input, init);
    });
    await chooseRelationTarget();
    await userEvent.click(addRelationButton());

    await toggleSection(/Зв’язки з іншими подіями/);
    release();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.timeline.toast.relationAdded),
    );
    await toggleSection(/Зв’язки з іншими подіями/);

    expect(
      await screen.findByRole("textbox", {
        name: messages.timeline.form.relationTargetPlaceholder,
      }),
    ).toBeInTheDocument();
    expect(addRelationButton()).toBeDisabled();
  });

  it("moves focus to the empty target search after adding a relation", async () => {
    renderEdit();
    await chooseRelationTarget();

    await userEvent.click(addRelationButton());

    const search = await screen.findByRole("textbox", {
      name: messages.timeline.form.relationTargetPlaceholder,
    });
    await waitFor(() => expect(search).toHaveFocus());
  });

  it("keeps the target and the type when adding the relation is rejected", async () => {
    renderEdit();
    const respond = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("/relations")) {
        return Promise.resolve(jsonResponse({ message: "conflict" }, 409));
      }
      if (respond === undefined) return Promise.reject(new Error("no route"));
      return respond(input, init);
    });
    await chooseRelationTarget();
    const foreshadows = messages.timeline.relationType.foreshadows;
    await userEvent.click(screen.getByRole("radio", { name: foreshadows }));

    await userEvent.click(addRelationButton());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(messages.timeline.toast.relationError),
    );
    expect(screen.getByText("Пророцтво відьми")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: foreshadows })).toBeChecked();
    expect(addRelationButton()).toBeEnabled();
  });

  it("does not close while a relation is being added", async () => {
    renderEdit();
    const respond = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("/relations")) return deferredResponse().promise;
      if (respond === undefined) return Promise.reject(new Error("no route"));
      return respond(input, init);
    });
    await chooseRelationTarget();
    await userEvent.click(addRelationButton());

    expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled();
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Редагувати подію" })).toBeInTheDocument();
  });

  it("saves the added relation without submitting the form", async () => {
    renderEdit();

    await chooseRelationTarget();
    await userEvent.click(addRelationButton());

    await waitFor(() => expect(relationCall()).toBeDefined());
    expect(bodyOf(relationCall())).toEqual({
      relationType: "related",
      targetEventId: "event-7",
    });
    expect(updateCall()).toBeUndefined();
  });
});

describe("EventFormDialog location suggestions", () => {
  const savedLocations: TimelineLocationUsageView[] = [
    { count: 3, location: "Каер Морен" },
    { count: 1, location: "Новіград" },
  ];

  beforeEach(() => {
    routeFetch({ locations: savedLocations });
  });

  async function focusLocationField() {
    renderForm();
    await toggleSection(/Деталі події/);
    await userEvent.click(locationField());
  }

  it("lists the saved locations with their usage counts when the field is focused", async () => {
    await focusLocationField();

    expect(
      await screen.findByRole("option", { name: "Каер Морен використано 3 рази" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Новіград використано 1 раз" })).toBeInTheDocument();
  });

  it("fills the location with a picked suggestion", async () => {
    await focusLocationField();

    await userEvent.click(
      await screen.findByRole("option", { name: "Новіград використано 1 раз" }),
    );

    expect(locationField()).toHaveValue("Новіград");
  });

  it("narrows the suggestions to the locations matching the typed text", async () => {
    await focusLocationField();
    await screen.findByRole("option", { name: "Новіград використано 1 раз" });

    await userEvent.type(locationField(), "мор");

    expect(
      screen.getByRole("option", { name: "Каер Морен використано 3 рази" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Новіград/ })).not.toBeInTheDocument();
  });

  it("submits a typed location as written even when it partially matches a suggestion", async () => {
    await focusLocationField();
    await screen.findByRole("option", { name: "Каер Морен використано 3 рази" });

    await userEvent.type(locationField(), "Каер");
    await userEvent.type(titleField(), "Облога фортеці");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти подію" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    expect(bodyOf(createCall())).toMatchObject({ location: "Каер", title: "Облога фортеці" });
  });

  it("requests the locations only once the details section is opened", async () => {
    renderForm();
    await toggleSection(/Місце в книзі/);
    await waitFor(() =>
      expect(callFor((url) => url.includes("/books/book-1/chapters"))).toBeDefined(),
    );
    expect(locationsRequests()).toHaveLength(0);

    await toggleSection(/Деталі події/);

    await waitFor(() => expect(locationsRequests()).toHaveLength(1));
  });

  it("swaps the saved location of an edited event for another suggestion", async () => {
    const locatedEvent = makeTimelineEventView({ id: "event-1", location: "Каер Морен" });
    routeFetch({ detail: makeTimelineEventDetailView(locatedEvent), locations: savedLocations });
    renderForm({ event: locatedEvent });

    await waitFor(() => expect(titleField()).toHaveFocus());

    await userEvent.clear(locationField());
    await userEvent.click(
      await screen.findByRole("option", { name: "Новіград використано 1 раз" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(updateCall()).toBeDefined());
    expect(bodyOf(updateCall())).toMatchObject({ location: "Новіград" });
  });

  it("refetches the locations after save-and-add-another so the new location is suggested", async () => {
    renderForm();
    await userEvent.type(titleField(), "Облога фортеці");
    await toggleSection(/Деталі події/);
    await userEvent.type(locationField(), "Цінтра");
    await waitFor(() => expect(locationsRequests()).toHaveLength(1));
    routeFetch({ locations: [...savedLocations, { count: 1, location: "Цінтра" }] });

    await userEvent.click(screen.getByRole("button", { name: "Зберегти й додати ще" }));
    await waitFor(() => expect(titleField()).toHaveValue(""));

    await waitFor(() => expect(locationsRequests()).toHaveLength(2));
    await userEvent.click(locationField());
    expect(
      await screen.findByRole("option", { name: "Цінтра використано 1 раз" }),
    ).toBeInTheDocument();
  });
});
