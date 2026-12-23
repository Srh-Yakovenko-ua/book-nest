import { defaultUserProfileSettings, UpdateReadingProgressInputSchema } from "@app/shared";
import { parseISO } from "date-fns";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { UpdateReadingProgressDialog } from "./update-reading-progress-dialog";

const reading = messages.books.details.reading;
const SERVER_MESSAGE = "Current page exceeds the book length";
const KYIV_AFTER_MIDNIGHT = parseISO("2026-11-15T22:30:00Z");

const book = makeBookView({
  pagesCount: 540,
  readingProgress: {
    abandonedAt: null,
    currentPage: 220,
    finishedAt: null,
    impression: null,
    lastProgressUpdateAt: "2026-01-25",
    note: null,
    pausedAt: null,
    rating: null,
    startedAt: "2026-01-20",
  },
  readingStatus: "reading",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let profileTimeZone: string = defaultUserProfileSettings.timezone;
let respondToBook: () => Promise<Response> | Response;
let respondToProgress: () => Promise<Response> | Response;

function bookAtPage(currentPage: number, lastProgressUpdateAt = "2026-01-26") {
  const { readingProgress } = book;
  if (readingProgress === null) throw new Error("the fixture book has no progress");
  return makeBookDetailsView({
    ...book,
    readingProgress: { ...readingProgress, currentPage, lastProgressUpdateAt },
  });
}

function dateTriggerName(day: string) {
  return `${reading.updateDialog.updateDate}, ${day}`;
}

function enterPage(page: number) {
  const field = screen.getByRole("spinbutton", {
    name: messages.books.readingStatus.fields.currentPage,
  });
  fireEvent.change(field, { target: { value: String(page) } });
}

function finishPayload(): unknown {
  const call = fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes(`/api/books/${book.id}/reading-status`) &&
      (init?.method ?? "GET").toUpperCase() === "POST",
  );
  return call === undefined ? undefined : JSON.parse(String(call[1]?.body));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function progressPayload(): unknown {
  const [call] = progressPosts();
  return call === undefined ? undefined : JSON.parse(String(call[1]?.body));
}

function progressPosts() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes(`/api/books/${book.id}/reading-progress`) &&
      (init?.method ?? "GET").toUpperCase() === "POST",
  );
}

beforeEach(() => {
  profileTimeZone = defaultUserProfileSettings.timezone;
  respondToBook = () => jsonResponse(makeBookDetailsView({ ...book }));
  respondToProgress = () => jsonResponse({ message: SERVER_MESSAGE }, 422);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/profile/settings"))
      return Promise.resolve(
        jsonResponse({ ...defaultUserProfileSettings, timezone: profileTimeZone }),
      );
    if (url.includes(`/api/books/${book.id}/reading-progress`) && method === "POST")
      return Promise.resolve(respondToProgress());
    if (url.includes(`/api/books/${book.id}/reading-status`) && method === "POST")
      return Promise.resolve(jsonResponse({ ...book, readingStatus: "finished" }));
    if (url.endsWith(`/api/books/${book.id}`)) return Promise.resolve(respondToBook());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("UpdateReadingProgressDialog server errors", () => {
  it("shows the translated save error instead of the server text when the update is rejected", async () => {
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    expect(screen.queryByText(SERVER_MESSAGE)).not.toBeInTheDocument();
  });
});

describe("UpdateReadingProgressDialog when the book moved further elsewhere", () => {
  it("asks to check the current progress and shows the saved page", async () => {
    respondToBook = () => jsonResponse(bookAtPage(300, "2026-01-26"));
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    enterPage(260);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(reading.errors.progressOutdated);
    expect(alert).toHaveTextContent(reading.pagesOnly.replace("{current}", "300"));
  });
});

describe("UpdateReadingProgressDialog page", () => {
  it("shows the error at the field when the page is past the end of the book", async () => {
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    enterPage(541);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    expect(
      await screen.findByText(reading.errors.pageOverTotal.replace("{total}", "540")),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton")).toHaveFocus();
    expect(progressPosts()).toHaveLength(0);
  });

  it("is clean again once the page is put back", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );
    enterPage(260);
    enterPage(220);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("UpdateReadingProgressDialog finishing", () => {
  const rated = makeBookView({
    ...book,
    readingProgress:
      book.readingProgress === null
        ? null
        : { ...book.readingProgress, impression: "First thoughts", rating: 7 },
  });

  function impressionField() {
    return screen.getByRole("textbox", { name: messages.books.readingStatus.fields.impression });
  }

  function finishedCheckbox() {
    return screen.getByRole("checkbox", { name: reading.updateDialog.markAsFinished });
  }

  it("sends null for a cleared impression and leaves the untouched rating out", async () => {
    renderWithProviders(<UpdateReadingProgressDialog book={rated} onOpenChange={vi.fn()} open />);

    await userEvent.click(finishedCheckbox());
    await userEvent.clear(impressionField());
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(finishPayload()).toMatchObject({ impression: null }));
    expect(finishPayload()).toMatchObject({ status: "finished" });
    expect(finishPayload()).not.toHaveProperty("rating");
  });

  it("moves focus to the finish toggle when the typed last page locks the page field", async () => {
    const { readingProgress } = rated;
    if (readingProgress === null) throw new Error("the fixture book has no progress");
    const user = userEvent.setup();
    renderWithProviders(
      <UpdateReadingProgressDialog
        book={{ ...rated, readingProgress: { ...readingProgress, currentPage: 54 } }}
        onOpenChange={vi.fn()}
        open
      />,
    );
    const page = screen.getByRole("spinbutton");

    await user.type(page, "0");

    expect(page).toBeDisabled();
    expect(page).toHaveValue("540");
    expect(finishedCheckbox()).toBeChecked();
    expect(finishedCheckbox()).toHaveFocus();

    await user.tab();

    expect(
      screen.getByRole("slider", { name: messages.books.readingStatus.fields.rating }),
    ).toHaveFocus();
    expect(page).toHaveValue("540");
    expect(impressionField()).toHaveValue("First thoughts");

    await user.click(finishedCheckbox());

    expect(finishedCheckbox()).not.toBeChecked();
    expect(page).toBeEnabled();
    expect(page).toHaveValue("540");
  });

  it("asks before leaving the finish drops a typed impression", async () => {
    const { option } = messages.common.form.branch;
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    await userEvent.click(finishedCheckbox());
    await userEvent.type(impressionField(), "Great");

    await userEvent.click(finishedCheckbox());
    expect(await screen.findByRole("alertdialog", { name: option.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.branch.cancel }));

    await waitFor(() => expect(finishedCheckbox()).toBeChecked());
    expect(impressionField()).toHaveValue("Great");

    await userEvent.click(finishedCheckbox());
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.form.branch.confirm }),
    );

    await waitFor(() => expect(finishedCheckbox()).not.toBeChecked());
    expect(screen.getByRole("spinbutton")).toHaveValue("220");
  });
});

describe("UpdateReadingProgressDialog date in the profile time zone", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(KYIV_AFTER_MIDNIGHT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the Kyiv day 2026-11-16 while UTC is still on the 15th", async () => {
    profileTimeZone = "Europe/Kyiv";
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);

    expect(
      await screen.findByRole("button", { name: dateTriggerName("16 листопада 2026") }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(progressPayload()).toMatchObject({ updateDate: "2026-11-16" }));
    expect(screen.queryByText(reading.errors.dateFuture)).not.toBeInTheDocument();
  });

  it("keeps 2026-11-16 out of reach for a UTC profile at the same instant", async () => {
    profileTimeZone = "UTC";
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(
      await screen.findByRole("button", { name: dateTriggerName("15 листопада 2026") }),
    );

    expect(await screen.findByRole("button", { name: /16-е листопада 2026/ })).toBeDisabled();
  });
});

describe("UpdateReadingProgressDialog busy state", () => {
  it("marks the dialog busy while the save is held and clears it once the rejected save returns", async () => {
    let releaseProgress: (response: Response) => void = () => undefined;
    respondToProgress = () =>
      new Promise<Response>((resolve) => {
        releaseProgress = resolve;
      });
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));
    await waitFor(() => expect(progressPayload()).toBeDefined());

    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();

    await act(async () => {
      releaseProgress(jsonResponse({ message: SERVER_MESSAGE }, 422));
    });

    await waitFor(() =>
      expect(screen.queryByText(messages.common.form.saving)).not.toBeInTheDocument(),
    );
  });

  it("stays open on Escape and offers no cancel while the save is on its way", async () => {
    respondToProgress = () => new Promise<Response>(() => undefined);
    const onOpenChange = vi.fn();
    renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));
    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: messages.common.form.cancel })).toBeDisabled();
  });
});

describe("UpdateReadingProgressDialog repeated submit", () => {
  it("sends one progress update when the save is double-clicked before it settles", async () => {
    respondToProgress = () => new Promise<Response>(() => undefined);
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    const submit = screen.getByRole("button", { name: messages.common.form.save });

    await user.dblClick(submit);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    await waitFor(() => expect(submit).toBeDisabled());

    expect(progressPosts()).toHaveLength(1);
  });

  it("sends the progress update again when the save is retried after a refusal", async () => {
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    const submit = screen.getByRole("button", { name: messages.common.form.save });

    await userEvent.click(submit);
    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);

    await waitFor(() => expect(progressPosts()).toHaveLength(2));
  });
});

describe("UpdateReadingProgressDialog when the answer is lost", () => {
  beforeEach(() => {
    respondToProgress = () => Promise.reject(new TypeError("Failed to fetch"));
  });

  it("closes as saved when the book now carries the entered page", async () => {
    respondToBook = () => {
      const sent = UpdateReadingProgressInputSchema.parse(progressPayload());
      return jsonResponse(bookAtPage(sent.currentPage, sent.updateDate));
    };
    const onOpenChange = vi.fn();
    renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );
    enterPage(260);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(progressPosts()).toHaveLength(1);
  });

  it("keeps a page typed after the save when a later check finds the first one", async () => {
    respondToBook = () => jsonResponse({ message: "Bad request" }, 400);
    const onOpenChange = vi.fn();
    renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );
    enterPage(260);
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    enterPage(300);
    respondToBook = () => {
      const sent = UpdateReadingProgressInputSchema.parse(progressPayload());
      return jsonResponse(bookAtPage(sent.currentPage, sent.updateDate));
    };
    await userEvent.click(check);

    await waitFor(() =>
      expect(screen.queryByText(messages.common.outcome.unresolved)).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("spinbutton")).toHaveValue("300");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not take the page saved before as proof of the new save", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.save }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("sends no second update by click or Enter while the result is unconfirmed", async () => {
    respondToBook = () => jsonResponse({ message: "Not found" }, 404);
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    const submit = screen.getByRole("button", { name: messages.common.form.save });

    await userEvent.click(submit);
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });
    expect(submit).toBeDisabled();
    expect(screen.queryByText(reading.errors.generic)).not.toBeInTheDocument();

    respondToBook = () => jsonResponse(makeBookDetailsView({ ...book, readingProgress: null }));
    fetchMock.mockClear();
    await userEvent.click(check);

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(submit).toBeDisabled();
    await userEvent.click(submit);
    await userEvent.type(screen.getByRole("spinbutton"), "{Enter}");
    const methods = new Set(fetchMock.mock.calls.map(([, init]) => init?.method ?? "GET"));
    expect([...methods]).toEqual(["GET"]);
  });
});
