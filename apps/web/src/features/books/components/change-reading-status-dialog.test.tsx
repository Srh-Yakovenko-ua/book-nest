import { defaultUserProfileSettings } from "@app/shared";
import { parseISO } from "date-fns";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";

const reading = messages.books.details.reading;
const statusOptions = messages.books.readingStatus.options;
const resetCopy = reading.statusDialog.reset;
const SERVER_MESSAGE = "Reading status transition is not allowed";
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

const finishedBook = makeBookView({
  pagesCount: 540,
  readingProgress: {
    abandonedAt: null,
    currentPage: 540,
    finishedAt: "2026-02-10",
    impression: null,
    lastProgressUpdateAt: "2026-02-10",
    note: null,
    pausedAt: null,
    rating: 4,
    startedAt: "2026-01-20",
  },
  readingStatus: "finished",
});

const pausedBook = makeBookView({
  pagesCount: 540,
  readingProgress: {
    abandonedAt: null,
    currentPage: 120,
    finishedAt: null,
    impression: null,
    lastProgressUpdateAt: "2026-02-01",
    note: null,
    pausedAt: "2026-02-01",
    rating: null,
    startedAt: "2026-01-20",
  },
  readingStatus: "paused",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let profileTimeZone: string = defaultUserProfileSettings.timezone;
let statusResponse: () => Response = rejectedStatusResponse;

function dateTriggerName(day: string) {
  return `${reading.statusDialog.date}, ${day}`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function rejectedStatusResponse(): Response {
  return jsonResponse({ message: SERVER_MESSAGE }, 422);
}

function statusPayload(): unknown {
  const call = fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes(`/api/books/${book.id}/reading-status`) &&
      (init?.method ?? "GET").toUpperCase() === "POST",
  );
  return call === undefined ? undefined : JSON.parse(String(call[1]?.body));
}

beforeEach(() => {
  profileTimeZone = defaultUserProfileSettings.timezone;
  statusResponse = rejectedStatusResponse;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/profile/settings"))
      return Promise.resolve(
        jsonResponse({ ...defaultUserProfileSettings, timezone: profileTimeZone }),
      );
    if (url.includes(`/api/books/${book.id}/reading-status`) && method === "POST")
      return Promise.resolve(statusResponse());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ChangeReadingStatusDialog server errors", () => {
  it("shows the translated save error instead of the server text when the change is rejected", async () => {
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    expect(screen.queryByText(SERVER_MESSAGE)).not.toBeInTheDocument();
  });
});

describe("ChangeReadingStatusDialog date in the profile time zone", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(KYIV_AFTER_MIDNIGHT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the Kyiv day 2026-11-16 while UTC is still on the 15th", async () => {
    profileTimeZone = "Europe/Kyiv";
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    expect(
      await screen.findByRole("button", { name: dateTriggerName("16 листопада 2026") }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() => expect(statusPayload()).toMatchObject({ date: "2026-11-16" }));
    expect(screen.queryByText(reading.errors.dateFuture)).not.toBeInTheDocument();
  });

  it("keeps 2026-11-16 out of reach for a UTC profile at the same instant", async () => {
    profileTimeZone = "UTC";
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    await userEvent.click(
      await screen.findByRole("button", { name: dateTriggerName("15 листопада 2026") }),
    );

    expect(await screen.findByRole("button", { name: /16-е листопада 2026/ })).toBeDisabled();
  });
});

describe("ChangeReadingStatusDialog reread intent", () => {
  it("starts a reread of a finished book without asking for a status", async () => {
    statusResponse = () => jsonResponse(makeBookView({ readingStatus: "rereading" }));
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} intent="reread" onOpenChange={vi.fn()} open />,
    );

    expect(screen.getByRole("dialog", { name: reading.intents.reread })).toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: reading.statusDialog.statusLabel }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.reread }));

    await waitFor(() => expect(statusPayload()).toMatchObject({ status: "rereading" }));
  });
});

describe("ChangeReadingStatusDialog reading data loss", () => {
  it("lists the rating among the cleared data and confirms only the rating as a loss", async () => {
    statusResponse = () => jsonResponse(makeBookView({ readingStatus: "not_started" }));
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.not_started }));
    const cleared = screen.getByRole("list", { name: resetCopy.cleared });
    expect(within(cleared).getByText(resetCopy.fields.rating)).toBeInTheDocument();
    expect(within(cleared).queryByText(resetCopy.fields.impression)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: resetCopy.confirmLoss }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() => expect(statusPayload()).toMatchObject({ status: "not_started" }));
    expect(statusPayload()).toHaveProperty("confirmedLosses", ["rating"]);
  });

  it("sends nothing until the loss is confirmed", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.not_started }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    expect(await screen.findByText(resetCopy.confirmRequired)).toBeInTheDocument();
    expect(statusPayload()).toBeUndefined();
  });

  it("stays open with an error when the server reports an unconfirmed loss", async () => {
    statusResponse = () =>
      jsonResponse(
        { code: "READING_STATUS_UNCONFIRMED_LOSS", message: "Unconfirmed reading data loss" },
        409,
      );
    const onOpenChange = vi.fn();
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={onOpenChange} open />,
    );

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.not_started }));
    await userEvent.click(screen.getByRole("checkbox", { name: resetCopy.confirmLoss }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    expect(await screen.findByRole("alert")).toHaveTextContent(reading.statusDialog.contextChanged);
    expect(screen.getByRole("dialog", { name: reading.intents.editStatus })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: reading.intentSubmit.editStatus })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("ChangeReadingStatusDialog resume intent", () => {
  it("leaves the resume mode unchosen and the save disabled until the reader picks one", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={pausedBook} intent="resume" onOpenChange={vi.fn()} open />,
    );

    const modes = screen.getByRole("radiogroup", { name: reading.statusDialog.resumeMode });
    expect(
      within(modes).getByRole("radio", { name: reading.statusDialog.modes.reading }),
    ).not.toBeChecked();
    expect(
      within(modes).getByRole("radio", { name: reading.statusDialog.modes.rereading }),
    ).not.toBeChecked();
    expect(screen.getByText(reading.statusDialog.modeRequired)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: reading.intentSubmit.resume })).toBeDisabled();
  });

  it("sends the mode the reader chose", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={pausedBook} intent="resume" onOpenChange={vi.fn()} open />,
    );

    await userEvent.click(
      screen.getByRole("radio", { name: reading.statusDialog.modes.rereading }),
    );
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.resume }));

    await waitFor(() => expect(statusPayload()).toMatchObject({ status: "rereading" }));
  });
});

describe("ChangeReadingStatusDialog for a book kept in progress", () => {
  it.each(["reading", "rereading"] as const)(
    "asks for the current page but no date while a %s book keeps its status",
    (readingStatus) => {
      renderWithProviders(
        <ChangeReadingStatusDialog book={{ ...book, readingStatus }} onOpenChange={vi.fn()} open />,
      );

      expect(
        screen.getByRole("spinbutton", { name: messages.books.readingStatus.fields.currentPage }),
      ).toBeInTheDocument();
      expect(screen.queryByText(reading.statusDialog.date)).not.toBeInTheDocument();
    },
  );
});
