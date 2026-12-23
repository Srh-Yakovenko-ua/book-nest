import "@testing-library/jest-dom/vitest";

import type { BookStoreLinksView } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { parseISO } from "date-fns";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { makeStoreLink } from "@/features/books-to-buy/model/books-to-buy.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { MarkBoughtDialog } from "./mark-bought-dialog";

const TODAY = new Date(2026, 7, 1, 9, 0, 0);
const TODAY_ISO = "2026-08-01";
const KYIV_AFTER_MIDNIGHT = parseISO("2026-11-15T22:30:00Z");

const book = makeBookView({ ownershipStatus: "want_to_buy", purchaseInfo: null });

const readeat = makeStoreLink({
  bookId: book.id,
  id: "link-readeat",
  price: 449,
  storeName: "Readeat",
  url: "https://readeat.com/last-wish",
});
const yakaboo = makeStoreLink({
  bookId: book.id,
  currency: "USD",
  id: "link-yakaboo",
  price: 20,
  storeName: "Yakaboo",
  url: "https://yakaboo.ua/last-wish",
});
const bookYe = makeStoreLink({
  bookId: book.id,
  currency: null,
  id: "link-book-ye",
  price: null,
  storeName: "Книгарня «Є»",
  url: "https://book-ye.com.ua/last-wish",
});

const trackedLinks: BookStoreLinksView = {
  bestOffer: { currency: "UAH", price: 449 },
  storeLinks: [yakaboo, readeat, bookYe],
};

const RADIO_NAMES = {
  bookYe: "Книгарня «Є» ціна не вказана",
  other: "Інше місце",
  readeat: "Readeat 449 грн",
  yakaboo: "Yakaboo 20 $",
} as const;

const fetchMock = vi.fn();

let respondToStoreLinks: () => Response;
let respondToBook: () => Response;
let respondToMarkBought: () => Promise<Response> | Response;
let profileTimeZone: string = defaultUserProfileSettings.timezone;

function currencyTrigger() {
  return screen.getByRole("combobox", { name: "Валюта" });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function markBoughtCall() {
  return fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes(`/api/books/${book.id}/ownership/mark-bought`) &&
      (init?.method ?? "GET").toUpperCase() === "POST",
  ) as [string, RequestInit] | undefined;
}

function markBoughtPayload() {
  return JSON.parse(String(markBoughtCall()?.[1].body)) as unknown;
}

function priceInput() {
  return screen.getByLabelText("Ціна");
}

function purchaseDateTriggerName(day: string) {
  return `${messages.books.details.ownership.buyConfirm.date}, ${day}`;
}

async function renderDialog(
  links: BookStoreLinksView = trackedLinks,
  onOpenChange = vi.fn(),
  onSuccess = vi.fn(),
) {
  respondToStoreLinks = () => jsonResponse(links);
  renderWithProviders(
    <MarkBoughtDialog book={book} onOpenChange={onOpenChange} onSuccess={onSuccess} open />,
  );
  await screen.findByLabelText("Ціна");
}

async function submitDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Підтвердити" }));
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.setSystemTime(TODAY);
  profileTimeZone = defaultUserProfileSettings.timezone;
  respondToStoreLinks = () => jsonResponse(trackedLinks);
  respondToBook = () => jsonResponse(makeBookDetailsView({ id: book.id }));
  respondToMarkBought = () => jsonResponse(makeBookView({ ownershipStatus: "owned" }));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes(`/api/books/${book.id}/store-links`) && method === "GET")
      return Promise.resolve(respondToStoreLinks());
    if (url.endsWith(`/api/books/${book.id}`) && method === "GET")
      return Promise.resolve(respondToBook());
    if (url.includes("/api/books/purchase-stores")) return Promise.resolve(jsonResponse([]));
    if (url.includes("/api/profile/settings"))
      return Promise.resolve(
        jsonResponse({ ...defaultUserProfileSettings, timezone: profileTimeZone }),
      );
    if (url.includes("/ownership/mark-bought") && method === "POST")
      return Promise.resolve(respondToMarkBought());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("MarkBoughtDialog source options", () => {
  it("lists every tracked store with its price and preselects the cheapest", async () => {
    await renderDialog();

    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: RADIO_NAMES.bookYe })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: RADIO_NAMES.readeat })).toBeChecked();
    expect(screen.getByRole("radio", { name: RADIO_NAMES.other })).not.toBeChecked();
  });

  it("names the source picker for assistive technology", async () => {
    await renderDialog();

    expect(screen.getByRole("radiogroup", { name: "Де ви купили книгу?" })).toBeInTheDocument();
  });

  it("prefills the price and the currency of the picked store", async () => {
    await renderDialog();

    expect(priceInput()).toHaveValue(449);

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));

    expect(priceInput()).toHaveValue(20);
    expect(currencyTrigger()).toHaveTextContent("USD");

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.bookYe }));

    expect(priceInput()).toHaveValue(null);
    expect(currencyTrigger()).toHaveTextContent("UAH");
  });

  it("reveals the manual store field when the book was bought somewhere else", async () => {
    await renderDialog();

    expect(screen.queryByLabelText("Магазин")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.other }));

    expect(screen.getByLabelText("Магазин")).toBeInTheDocument();
  });

  it("drops the price of the store you leave behind for another place", async () => {
    await renderDialog();

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));

    expect(priceInput()).toHaveValue(20);
    expect(currencyTrigger()).toHaveTextContent("USD");

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.other }));

    expect(priceInput()).toHaveValue(null);
    expect(currencyTrigger()).toHaveTextContent("UAH");
  });

  it("skips the source picker when the book has no tracked links", async () => {
    await renderDialog({ bestOffer: null, storeLinks: [] });

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Магазин")).toBeInTheDocument();
  });

  it("warns when the tracked stores could not be loaded", async () => {
    respondToStoreLinks = () => jsonResponse({ message: "boom" }, 500);
    renderWithProviders(<MarkBoughtDialog book={book} onOpenChange={vi.fn()} open />);

    expect(
      await screen.findByText("Не вдалося завантажити збережені магазини"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.common.retry })).toBeEnabled();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Магазин")).toBeInTheDocument();
  });

  it("keeps the legacy purchase plan as the manual default", async () => {
    respondToStoreLinks = () => jsonResponse({ bestOffer: null, storeLinks: [] });
    const legacyBook = makeBookView({
      ownershipStatus: "want_to_buy",
      purchaseInfo: {
        currency: "UAH",
        expectedPrice: 310,
        note: null,
        purchasedAt: null,
        storeName: "Книгарня «Є»",
        storeUrl: null,
      },
    });
    renderWithProviders(<MarkBoughtDialog book={legacyBook} onOpenChange={vi.fn()} open />);

    expect(await screen.findByLabelText("Магазин")).toHaveValue("Книгарня «Є»");
    expect(priceInput()).toHaveValue(310);
  });
});

describe("MarkBoughtDialog payload", () => {
  it("posts the store name of the selected link verbatim", async () => {
    const onOpenChange = vi.fn();
    await renderDialog(trackedLinks, onOpenChange);

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));
    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({
      currency: "USD",
      expectedPrice: 20,
      purchasedAt: TODAY_ISO,
      storeName: "Yakaboo",
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("posts an edited price together with the selected store", async () => {
    await renderDialog();

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));
    await userEvent.clear(priceInput());
    await userEvent.type(priceInput(), "380");
    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({
      currency: "USD",
      expectedPrice: 380,
      purchasedAt: TODAY_ISO,
      storeName: "Yakaboo",
    });
  });

  it("posts the manually typed store", async () => {
    await renderDialog();

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.other }));
    await userEvent.type(screen.getByLabelText("Магазин"), "Книгарня біля дому");
    await userEvent.type(priceInput(), "500");
    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({
      currency: "UAH",
      expectedPrice: 500,
      purchasedAt: TODAY_ISO,
      storeName: "Книгарня біля дому",
    });
  });
});

describe("MarkBoughtDialog saved purchase plan", () => {
  const plannedBook = makeBookView({
    ownershipStatus: "want_to_buy",
    purchaseInfo: {
      currency: "UAH",
      expectedPrice: 250,
      note: null,
      purchasedAt: null,
      storeName: "Stored shop",
      storeUrl: null,
    },
  });

  async function renderPlanned(onOpenChange = vi.fn()) {
    respondToStoreLinks = () => jsonResponse({ bestOffer: null, storeLinks: [] });
    renderWithProviders(<MarkBoughtDialog book={plannedBook} onOpenChange={onOpenChange} open />);
    await screen.findByLabelText("Ціна");
  }

  it("leaves the untouched store and price out of the request", async () => {
    await renderPlanned();

    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({ purchasedAt: TODAY_ISO });
  });

  it("sends null for a cleared store and price without a lone currency", async () => {
    await renderPlanned();

    await userEvent.clear(priceInput());
    await userEvent.clear(screen.getByLabelText("Магазин"));
    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({
      expectedPrice: null,
      purchasedAt: TODAY_ISO,
      storeName: null,
    });
  });

  it("sends a new price together with its currency", async () => {
    await renderPlanned();

    await userEvent.clear(priceInput());
    await userEvent.type(priceInput(), "300");
    await submitDialog();

    await waitFor(() => expect(markBoughtCall()).toBeDefined());
    expect(markBoughtPayload()).toEqual({
      currency: "UAH",
      expectedPrice: 300,
      purchasedAt: TODAY_ISO,
    });
  });

  it("closes without a question once the price is put back", async () => {
    const onOpenChange = vi.fn();
    await renderPlanned(onOpenChange);

    await userEvent.clear(priceInput());
    await userEvent.type(priceInput(), "250");
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("MarkBoughtDialog typed price", () => {
  it("asks before another store replaces it", async () => {
    await renderDialog();
    await userEvent.clear(priceInput());
    await userEvent.type(priceInput(), "380");

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.form.branch.cancel }),
    );

    expect(await screen.findByRole("radio", { name: RADIO_NAMES.readeat })).toBeChecked();
    expect(priceInput()).toHaveValue(380);

    await userEvent.click(screen.getByRole("radio", { name: RADIO_NAMES.yakaboo }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.form.branch.confirm }),
    );

    expect(priceInput()).toHaveValue(20);
  });
});

describe("MarkBoughtDialog repeated submit", () => {
  it("sends one request when the confirm is double-clicked", async () => {
    respondToMarkBought = () => new Promise<Response>(() => undefined);
    await renderDialog();

    await userEvent.dblClick(screen.getByRole("button", { name: "Підтвердити" }));

    expect(await screen.findByText(messages.common.form.saving)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes("/ownership/mark-bought")),
    ).toHaveLength(1);
  });
});

describe("MarkBoughtDialog when the answer is lost", () => {
  it("closes after one read that shows the purchase", async () => {
    let detailReads = 0;
    respondToMarkBought = () => Promise.reject(new TypeError("Failed to fetch"));
    respondToBook = () => {
      detailReads += 1;
      return jsonResponse(
        makeBookDetailsView({
          id: book.id,
          ownershipStatus: "owned",
          purchaseInfo: {
            currency: "UAH",
            expectedPrice: 449,
            note: null,
            purchasedAt: TODAY_ISO,
            storeName: "Readeat",
            storeUrl: null,
          },
        }),
      );
    };
    const onOpenChange = vi.fn();
    await renderDialog(trackedLinks, onOpenChange);

    await submitDialog();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(detailReads).toBe(1);
  });
});

describe("MarkBoughtDialog purchase date in the profile time zone", () => {
  beforeEach(() => {
    vi.setSystemTime(KYIV_AFTER_MIDNIGHT);
  });

  it("saves the Kyiv day 2026-11-16 while UTC is still on the 15th", async () => {
    profileTimeZone = "Europe/Kyiv";
    await renderDialog();

    expect(
      await screen.findByRole("button", { name: purchaseDateTriggerName("16 листопада 2026") }),
    ).toBeInTheDocument();
    await submitDialog();

    await waitFor(() => expect(markBoughtPayload()).toMatchObject({ purchasedAt: "2026-11-16" }));
    expect(
      screen.queryByText(messages.books.details.ownership.errors.purchaseDateFuture),
    ).not.toBeInTheDocument();
  });

  it("keeps 2026-11-16 out of reach for a UTC profile at the same instant", async () => {
    profileTimeZone = "UTC";
    await renderDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: purchaseDateTriggerName("15 листопада 2026") }),
    );

    expect(await screen.findByRole("button", { name: /16-е листопада 2026/ })).toBeDisabled();
  });
});

describe("MarkBoughtDialog server errors", () => {
  it("shows the translated save error instead of a bare HTTP status for a field-error response", async () => {
    respondToMarkBought = () =>
      jsonResponse(
        { errorsMessages: [{ field: "storeName", message: "storeName must be a string" }] },
        400,
      );
    await renderDialog();

    await submitDialog();

    expect(
      await screen.findByText(messages.books.details.ownership.errors.generic),
    ).toBeInTheDocument();
    expect(screen.queryByText("HTTP 400")).not.toBeInTheDocument();
  });
});

describe("MarkBoughtDialog while saving", () => {
  it("cannot be dismissed while the purchase is pending and closes once it lands", async () => {
    let releaseMarkBought: (response: Response) => void = () => undefined;
    respondToMarkBought = () =>
      new Promise<Response>((resolve) => {
        releaseMarkBought = resolve;
      });
    const onOpenChange = vi.fn();
    const onSuccess = vi.fn();
    await renderDialog(trackedLinks, onOpenChange, onSuccess);

    await submitDialog();
    await waitFor(() => expect(screen.getByRole("button", { name: "Підтвердити" })).toBeDisabled());

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled();

    releaseMarkBought(jsonResponse(makeBookView({ ownershipStatus: "owned" })));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
