import { MAX_STORE_LINKS_PER_BOOK, STORE_LINK_ERROR_CODES } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { WantToBuyDialog } from "./want-to-buy-dialog";

const buyDialog = messages.books.details.ownership.buyDialog;
const maxLinksText = messages.books.details.ownership.errors.maxLinks.replace(
  "{max}",
  String(MAX_STORE_LINKS_PER_BOOK),
);
const SERVER_MESSAGE = "Book already has the maximum number of store links";

const book = makeBookView({ ownershipStatus: "none", purchaseInfo: null });

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes(`/api/books/${book.id}/ownership/want-to-buy`) && method === "POST")
      return Promise.resolve(
        jsonResponse(
          { code: STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED, message: SERVER_MESSAGE },
          409,
        ),
      );
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("WantToBuyDialog while the save is on its way", () => {
  it("cannot be dismissed with Escape or the cancel button", async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    const onOpenChange = vi.fn();
    renderWithProviders(<WantToBuyDialog book={book} onOpenChange={onOpenChange} open />);

    await userEvent.click(screen.getByRole("button", { name: buyDialog.submit }));
    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: messages.common.form.cancel })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("WantToBuyDialog after a lost answer", () => {
  it("closes once the book reads as wanted, although the book carries no store link", async () => {
    const onOpenChange = vi.fn();
    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        (init?.method ?? "GET") === "POST"
          ? jsonResponse({ message: "Boom" }, 500)
          : jsonResponse(
              makeBookDetailsView({ ownershipStatus: "want_to_buy", purchaseInfo: null }),
            ),
      ),
    );
    renderWithProviders(<WantToBuyDialog book={book} onOpenChange={onOpenChange} open />);

    await userEvent.type(screen.getByLabelText(buyDialog.storeName), "Yakaboo");
    await userEvent.type(screen.getByLabelText(buyDialog.storeUrl), "https://yakaboo.ua/book");
    await userEvent.click(screen.getByRole("button", { name: buyDialog.submit }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});

describe("WantToBuyDialog price", () => {
  it("asks for the currency next to its control when a price has none", async () => {
    renderWithProviders(<WantToBuyDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.type(screen.getByLabelText(buyDialog.storeName), "Yakaboo");
    await userEvent.type(screen.getByLabelText(buyDialog.storeUrl), "https://yakaboo.ua/book");
    await userEvent.type(screen.getByLabelText(buyDialog.expectedPrice), "380");
    await userEvent.click(screen.getByRole("button", { name: buyDialog.submit }));

    await waitFor(() =>
      expect(
        screen.getByRole("combobox", { name: buyDialog.currency }),
      ).toHaveAccessibleDescription(messages.common.form.required.currency),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/ownership/want-to-buy"),
      expect.anything(),
    );
  });
});

describe("WantToBuyDialog server errors", () => {
  it("names the store link limit in Ukrainian when the server refuses another link", async () => {
    renderWithProviders(<WantToBuyDialog book={book} onOpenChange={vi.fn()} open />);

    await userEvent.click(screen.getByRole("button", { name: buyDialog.submit }));

    expect(await screen.findByText(maxLinksText)).toBeInTheDocument();
    expect(screen.queryByText(SERVER_MESSAGE)).not.toBeInTheDocument();
  });
});
