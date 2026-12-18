import "@testing-library/jest-dom/vitest";
import { defaultUserProfileSettings } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { StartReadingDialog } from "./start-reading-dialog";

const copy = messages.readingQueue.start;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let startResponse: () => Response = () => jsonResponse(emptyQueue());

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

    await userEvent.click(screen.getByRole("button", { name: copy.cancel }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(startRequest()).toBeUndefined();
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
