import type { ReadingLossField } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { parseISO } from "date-fns";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";

const reading = messages.books.details.reading;
const statusOptions = messages.books.readingStatus.options;
const resetCopy = reading.statusDialog.reset;
const conflictCopy = reading.statusDialog.conflict;
const refreshedNotice = conflictCopy.refreshed.replace("{fields}", conflictCopy.fields.impression);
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

const finishedBookWithImpression = makeBookDetailsView({
  pagesCount: 540,
  readingProgress: {
    abandonedAt: null,
    currentPage: 540,
    finishedAt: "2026-02-10",
    impression: "A twist I did not see coming",
    lastProgressUpdateAt: "2026-02-12",
    note: null,
    pausedAt: null,
    rating: 4,
    startedAt: "2026-01-20",
  },
  readingStatus: "finished",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let profileTimeZone: string = defaultUserProfileSettings.timezone;
let statusResponse: () => Promise<Response> | Response = rejectedStatusResponse;
let detailResponse: () => Promise<Response> = currentBookResponse;

function currentBookResponse(): Promise<Response> {
  return Promise.resolve(jsonResponse(finishedBookWithImpression));
}

function dateTriggerName(day: string) {
  return `${reading.statusDialog.date}, ${day}`;
}

function detailReads() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).endsWith(`/api/books/${book.id}`) &&
      (init?.method ?? "GET").toUpperCase() === "GET",
  );
}

function impressionField() {
  return screen.getByRole("textbox", { name: messages.books.readingStatus.fields.impression });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lossConflictResponse(losses: ReadingLossField[]): Response {
  return jsonResponse(
    {
      code: "READING_STATUS_UNCONFIRMED_LOSS",
      details: { unconfirmedLosses: losses },
      message: "Unconfirmed reading data loss",
    },
    409,
  );
}

async function reachLossConflict(losses: ReadingLossField[]) {
  const replies = [lossConflictResponse(losses)];
  statusResponse = () =>
    replies.shift() ?? jsonResponse(makeBookView({ readingStatus: "not_started" }));
  await userEvent.click(screen.getByRole("radio", { name: statusOptions.not_started }));
  await userEvent.click(screen.getByRole("checkbox", { name: resetCopy.confirmLoss }));
  await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));
  await screen.findByText(messages.common.form.errors.conflict);
}

function rejectedStatusResponse(): Response {
  return jsonResponse({ message: SERVER_MESSAGE }, 422);
}

function statusPayload(): unknown {
  return statusPayloads()[0];
}

function statusPayloads(): unknown[] {
  return fetchMock.mock.calls
    .filter(
      ([url, init]) =>
        String(url).includes(`/api/books/${book.id}/reading-status`) &&
        (init?.method ?? "GET").toUpperCase() === "POST",
    )
    .map(([, init]): unknown => JSON.parse(String(init?.body)));
}

beforeEach(() => {
  profileTimeZone = defaultUserProfileSettings.timezone;
  statusResponse = rejectedStatusResponse;
  detailResponse = currentBookResponse;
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
    if (url.endsWith(`/api/books/${book.id}`) && method === "GET") return detailResponse();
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

  it("parks focus on the dialog while the save is held, then moves it to the unconfirmed result after a 500", async () => {
    let releaseStatus: (response: Response) => void = () => undefined;
    statusResponse = () =>
      new Promise<Response>((resolve) => {
        releaseStatus = resolve;
      });
    const onOpenChange = vi.fn();
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={onOpenChange} open />);
    const dialog = screen.getByRole("dialog", { name: reading.intents.editStatus });

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));
    await waitFor(() => expect(statusPayloads()).toHaveLength(1));

    await waitFor(() => expect(dialog).toHaveFocus());

    await act(async () => {
      releaseStatus(jsonResponse({ message: "Internal server error" }, 500));
    });

    const notice = await screen.findByRole("status");
    await waitFor(() => expect(notice).toHaveTextContent(messages.common.outcome.unresolved));
    await waitFor(() => expect(notice).toHaveFocus());
    expect(onOpenChange).not.toHaveBeenCalled();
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

  it("explains an unconfirmed loss and asks to confirm it again", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={onOpenChange} open />,
    );

    await reachLossConflict(["impression"]);

    expect(await screen.findByText(refreshedNotice)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: statusOptions.not_started })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: resetCopy.confirmLoss })).not.toBeChecked();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each([
    { body: { message: "Conflict" }, label: "without a code" },
    {
      body: { code: "READING_STATUS_UNCONFIRMED_LOSS", message: "Unconfirmed reading data loss" },
      label: "with the loss code but no details",
    },
  ])("shows the generic error and keeps saving usable on a conflict $label", async ({ body }) => {
    statusResponse = () => jsonResponse(body, 409);
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.not_started }));
    await userEvent.click(screen.getByRole("checkbox", { name: resetCopy.confirmLoss }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: reading.intentSubmit.editStatus })).toBeEnabled();
    expect(screen.queryByRole("button", { name: conflictCopy.refresh })).not.toBeInTheDocument();
  });

  it("holds the save back until the current data is loaded", async () => {
    let releaseDetail: () => void = () => undefined;
    const detailGate = new Promise<void>((resolve) => {
      releaseDetail = resolve;
    });
    detailResponse = () => detailGate.then(() => jsonResponse(finishedBookWithImpression));
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);
    const submit = screen.getByRole("button", { name: reading.intentSubmit.editStatus });
    expect(submit).toBeDisabled();

    releaseDetail();

    await waitFor(() => expect(submit).toBeEnabled());
  });

  it("offers to load the current data again when the first read fails", async () => {
    detailResponse = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);
    expect(await screen.findByText(messages.common.form.errors.refetch)).toHaveAttribute(
      "role",
      "alert",
    );
    detailResponse = currentBookResponse;
    await userEvent.click(screen.getByRole("button", { name: conflictCopy.refresh }));

    expect(await screen.findByText(refreshedNotice)).toBeInTheDocument();
  });

  it("shows the current value and what the reset now clears", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);

    expect(await screen.findByText("A twist I did not see coming")).toBeInTheDocument();
    const cleared = screen.getByRole("list", { name: resetCopy.cleared });
    expect(within(cleared).getByText(resetCopy.fields.impression)).toBeInTheDocument();
  });

  it("keeps the text typed before the conflict", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );
    await userEvent.type(impressionField(), "My own words");

    await reachLossConflict(["impression"]);
    await screen.findByText(refreshedNotice);
    await userEvent.click(screen.getByRole("radio", { name: statusOptions.finished }));

    expect(impressionField()).toHaveValue("My own words");
  });

  it("takes over the current text when nothing was typed before the conflict", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);
    await screen.findByText(refreshedNotice);
    await userEvent.click(screen.getByRole("radio", { name: statusOptions.finished }));

    expect(impressionField()).toHaveValue("A twist I did not see coming");
  });

  it("resends only once the loss is confirmed again", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);
    await screen.findByText(refreshedNotice);
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    expect(await screen.findByText(resetCopy.confirmRequired)).toBeInTheDocument();
    expect(statusPayloads()).toHaveLength(1);

    await userEvent.click(screen.getByRole("checkbox", { name: resetCopy.confirmLoss }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() => expect(statusPayloads()).toHaveLength(2));
    expect(statusPayloads()[1]).toHaveProperty("confirmedLosses", ["rating", "impression"]);
  });

  it("moves focus to the notice once the current data is loaded", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={vi.fn()} open />,
    );

    await reachLossConflict(["impression"]);

    const notice = await screen.findByText(refreshedNotice);
    await waitFor(() => expect(notice.parentElement).toHaveFocus());
  });
});

describe("ChangeReadingStatusDialog changed fields", () => {
  it("sends null for a cleared impression and leaves the untouched rating out", async () => {
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBookWithImpression} onOpenChange={vi.fn()} open />,
    );

    await userEvent.clear(impressionField());
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() =>
      expect(statusPayload()).toEqual({
        date: "2026-02-10",
        impression: null,
        status: "finished",
      }),
    );
  });

  it("is clean again once the change is reverted", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={onOpenChange} open />);

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    expect(screen.queryByText(messages.common.form.noChanges)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: statusOptions.reading }));

    expect(screen.getByText(messages.common.form.noChanges)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before it drops a typed impression", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <ChangeReadingStatusDialog book={finishedBook} onOpenChange={onOpenChange} open />,
    );

    await userEvent.type(impressionField(), "Draft");
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("ChangeReadingStatusDialog submission", () => {
  it("sends one request when the save is double-clicked", async () => {
    statusResponse = () => new Promise<Response>(() => undefined);
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={vi.fn()} open />);
    await user.click(screen.getByRole("radio", { name: statusOptions.paused }));

    await user.dblClick(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() => expect(statusPayloads()).toHaveLength(1));
    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();
    expect(statusPayloads()).toHaveLength(1);
  });

  it("closes after one read when the answer was lost but the status is saved", async () => {
    statusResponse = () => Promise.reject(new TypeError("Failed to fetch"));
    detailResponse = () => {
      const { date } = z.object({ date: z.string() }).parse(statusPayload());
      return Promise.resolve(
        jsonResponse(
          makeBookDetailsView({
            ...pausedBook,
            readingProgress: {
              abandonedAt: null,
              currentPage: 220,
              finishedAt: null,
              impression: null,
              lastProgressUpdateAt: "2026-01-25",
              note: null,
              pausedAt: date,
              rating: null,
              startedAt: "2026-01-20",
            },
          }),
        ),
      );
    };
    const onOpenChange = vi.fn();
    renderWithProviders(<ChangeReadingStatusDialog book={book} onOpenChange={onOpenChange} open />);

    await userEvent.click(screen.getByRole("radio", { name: statusOptions.paused }));
    await userEvent.click(screen.getByRole("button", { name: reading.intentSubmit.editStatus }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(statusPayloads()).toHaveLength(1);
    expect(detailReads()).toHaveLength(1);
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
