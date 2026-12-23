import "@testing-library/jest-dom/vitest";
import { defaultUserProfileSettings } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookDetailsView } from "./book-details.fixtures";
import { StartReadingDialog } from "./start-reading-dialog";

const copy = messages.readingQueue.start;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let bookResponse: () => Promise<Response> | Response = () =>
  jsonResponse(makeBookDetailsView({ id: "book-1" }));
let startResponse: () => Promise<Response> | Response = () => jsonResponse(emptyQueue());

function emptyQueue() {
  return { count: 0, items: [], totalCount: 0, totalPagesCount: 0 };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog(onOpenChange: (open: boolean) => void = vi.fn()) {
  renderWithProviders(
    <StartReadingDialog book={{ id: "book-1", title: "Перша" }} onOpenChange={onOpenChange} />,
  );
}

function startRequest() {
  return fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes("/start-reading") && (init?.method ?? "GET").toUpperCase() === "POST",
  );
}

function startRequestBody(): unknown {
  const call = startRequest();
  return call === undefined ? undefined : JSON.parse(String(call[1]?.body));
}

beforeEach(() => {
  startResponse = () => jsonResponse(emptyQueue());
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/profile/settings")) {
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    }
    if (url.endsWith("/api/books/book-1") && method === "GET") {
      return Promise.resolve(bookResponse());
    }
    if (url.includes("/start-reading") && method === "POST") {
      return Promise.resolve(startResponse());
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("StartReadingDialog", () => {
  it("opens with the remove-from-queue checkbox checked by default", () => {
    renderDialog();

    expect(screen.getByRole("checkbox", { name: copy.removeLabel })).toBeChecked();
  });

  it("starts reading and removes the book from the queue by default", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => expect(startRequest()).toBeDefined());
    expect(String(startRequest()?.[0])).toContain("/api/reading-queue/book-1/start-reading");
    expect(startRequestBody()).toEqual({ removeFromQueue: true });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("keeps the book in the queue when the checkbox is unchecked", async () => {
    renderDialog();

    await userEvent.click(screen.getByRole("checkbox", { name: copy.removeLabel }));
    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => expect(startRequestBody()).toEqual({ removeFromQueue: false }));
  });

  it("closes without starting when cancelled", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(startRequest()).toBeUndefined();
  });

  it("cannot be dismissed while the start is on its way", async () => {
    startResponse = () => new Promise<Response>(() => undefined);
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));
    await waitFor(() => expect(startRequest()).toBeDefined());
    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: messages.common.form.cancel })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes as started when the answer was lost but the book is being read", async () => {
    startResponse = () => Promise.reject(new TypeError("Failed to fetch"));
    bookResponse = () =>
      jsonResponse(makeBookDetailsView({ id: "book-1", readingStatus: "reading" }));
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("does not take a book still waiting in the queue as started", async () => {
    startResponse = () => Promise.reject(new TypeError("Failed to fetch"));
    bookResponse = () =>
      jsonResponse(
        makeBookDetailsView({ id: "book-1", isInReadingQueue: true, readingStatus: "reading" }),
      );
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("holds back a second start while the first one is being checked", async () => {
    startResponse = () => Promise.reject(new TypeError("Failed to fetch"));
    bookResponse = () => new Promise<Response>(() => undefined);
    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(await screen.findByText(messages.common.outcome.checking)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirm })).toBeDisabled();
  });

  it("asks to check the result when a lost start left the book unread", async () => {
    startResponse = () => Promise.reject(new TypeError("Failed to fetch"));
    bookResponse = () =>
      jsonResponse(makeBookDetailsView({ id: "book-1", readingStatus: "not_started" }));
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stays open with the stale-start message when the queue changed meanwhile", async () => {
    startResponse = () =>
      jsonResponse({ code: "READING_QUEUE_STALE_START", message: "Queue start is stale" }, 409);
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.stale);
    expect(screen.getByRole("button", { name: copy.confirm })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
