import { defaultUserProfileSettings } from "@app/shared";
import { parseISO } from "date-fns";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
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
let respondToProgress: () => Promise<Response> | Response;

function dateTriggerName(day: string) {
  return `${reading.updateDialog.updateDate}, ${day}`;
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

    await userEvent.click(screen.getByRole("button", { name: reading.updateDialog.submit }));

    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    expect(screen.queryByText(SERVER_MESSAGE)).not.toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: reading.updateDialog.submit }));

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
    const dialog = screen.getByRole("dialog", { name: reading.updateDialog.title });

    await userEvent.click(screen.getByRole("button", { name: reading.updateDialog.submit }));
    await waitFor(() => expect(progressPayload()).toBeDefined());

    await waitFor(() => expect(dialog).toHaveAttribute("aria-busy", "true"));

    await act(async () => {
      releaseProgress(jsonResponse({ message: SERVER_MESSAGE }, 422));
    });

    await waitFor(() => expect(dialog).toHaveAttribute("aria-busy", "false"));
  });

  it("reopens without the busy state after the dialog was cancelled mid-save", async () => {
    respondToProgress = () => new Promise<Response>(() => undefined);
    const onOpenChange = vi.fn();
    const { rerender } = renderWithProviders(
      <UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />,
    );
    const dialog = screen.getByRole("dialog", { name: reading.updateDialog.title });
    await userEvent.click(screen.getByRole("button", { name: reading.updateDialog.submit }));
    await waitFor(() => expect(dialog).toHaveAttribute("aria-busy", "true"));

    await userEvent.click(screen.getByRole("button", { name: messages.books.actions.cancel }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(<UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open={false} />);
    rerender(<UpdateReadingProgressDialog book={book} onOpenChange={onOpenChange} open />);

    const reopened = await screen.findByRole("dialog", { name: reading.updateDialog.title });
    expect(reopened).toHaveAttribute("aria-busy", "false");
  });
});

describe("UpdateReadingProgressDialog repeated submit", () => {
  it("sends one progress update when the save is double-clicked before it settles", async () => {
    respondToProgress = () => new Promise<Response>(() => undefined);
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    const submit = screen.getByRole("button", { name: reading.updateDialog.submit });

    await user.dblClick(submit);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    await waitFor(() => expect(submit).toBeDisabled());

    expect(progressPosts()).toHaveLength(1);
  });

  it("sends the progress update again when the save is retried after a 500", async () => {
    respondToProgress = () => jsonResponse({ message: "Internal server error" }, 500);
    renderWithProviders(<UpdateReadingProgressDialog book={book} onOpenChange={vi.fn()} open />);
    const submit = screen.getByRole("button", { name: reading.updateDialog.submit });

    await userEvent.click(submit);
    expect(await screen.findByText(reading.errors.generic)).toBeInTheDocument();
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);

    await waitFor(() => expect(progressPosts()).toHaveLength(2));
  });
});
