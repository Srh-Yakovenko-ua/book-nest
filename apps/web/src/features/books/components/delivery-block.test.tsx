import type { DeliveryView } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { parseISO } from "date-fns";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { DeliveryBlock } from "./delivery-block";

const deliveryMessages = messages.books.details.delivery;
const common = messages.common;
const SERVER_MESSAGE = "Delivery not found";
const KYIV_AFTER_MIDNIGHT = parseISO("2026-11-15T22:30:00Z");

const activeDelivery: DeliveryView = {
  cancelledAt: null,
  cancelReason: null,
  createdAt: "2026-06-01T10:00:00.000Z",
  currency: "UAH",
  deliveryService: "Нова пошта",
  expectedDeliveryDate: null,
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  isFree: false,
  note: null,
  orderDate: "2026-06-01",
  orderNumber: "100500",
  price: 420,
  receivedAt: null,
  status: "ordered",
  storeName: "Книгарня «Є»",
  trackingNumber: null,
  trackingUrl: null,
  updatedAt: "2026-06-01T10:00:00.000Z",
};

const book = makeBookView({
  delivery: { active: activeDelivery, latest: activeDelivery, totalCount: 1 },
  loanInfo: null,
  ownershipStatus: "in_transit",
  purchaseInfo: null,
});

const deliveryDueOn15th: DeliveryView = { ...activeDelivery, expectedDeliveryDate: "2026-11-15" };

const bookDueOn15th = makeBookView({
  delivery: { active: deliveryDueOn15th, latest: deliveryDueOn15th, totalCount: 1 },
  loanInfo: null,
  ownershipStatus: "in_transit",
  purchaseInfo: null,
});

function receivedBookAt(receivedAt: string) {
  const received: DeliveryView = {
    ...activeDelivery,
    orderDate: "2026-02-01",
    receivedAt,
    status: "received",
  };
  return makeBookView({
    delivery: { active: null, latest: received, totalCount: 1 },
    loanInfo: null,
    ownershipStatus: "owned",
    purchaseInfo: null,
  });
}

const olderDelivery: DeliveryView = {
  ...activeDelivery,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  receivedAt: "2026-03-02T10:00:00.000Z",
  status: "received",
  storeName: "Yakaboo",
};

const fetchMock = vi.fn();

let profileTimeZone: string = defaultUserProfileSettings.timezone;

let historyStatus = 200;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

beforeEach(() => {
  profileTimeZone = defaultUserProfileSettings.timezone;
  historyStatus = 200;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/profile/settings"))
      return Promise.resolve(
        jsonResponse({ ...defaultUserProfileSettings, timezone: profileTimeZone }),
      );
    if (
      url.includes(`/api/books/${book.id}/deliveries/${activeDelivery.id}/receive`) &&
      method === "POST"
    )
      return Promise.resolve(jsonResponse({ message: SERVER_MESSAGE }, 404));
    if (url.endsWith(`/api/books/${book.id}/deliveries`) && method === "GET") {
      if (historyStatus !== 200) {
        return Promise.resolve(jsonResponse({ message: "boom" }, historyStatus));
      }
      return Promise.resolve(jsonResponse([olderDelivery]));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryBlock receive", () => {
  it("tells in Ukrainian that the delivery is gone when receiving it answers 404", async () => {
    renderWithProviders(<DeliveryBlock book={book} />);

    await userEvent.click(screen.getByRole("button", { name: deliveryMessages.actions.receive }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(deliveryMessages.errors.notFound));
    expect(toast.error).not.toHaveBeenCalledWith(SERVER_MESSAGE);
  });
});

describe("DeliveryBlock delayed hint in the profile time zone", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(KYIV_AFTER_MIDNIGHT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("flags a delivery due on 2026-11-15 as delayed once the Kyiv day is the 16th", async () => {
    profileTimeZone = "Europe/Kyiv";
    renderWithProviders(<DeliveryBlock book={bookDueOn15th} />);

    expect(await screen.findByText(deliveryMessages.hints.delayed)).toBeInTheDocument();
  });

  it("does not flag it for a UTC profile, where the 15th is still today", async () => {
    profileTimeZone = "UTC";
    renderWithProviders(<DeliveryBlock book={bookDueOn15th} />);

    await waitFor(() =>
      expect(screen.queryByText(deliveryMessages.hints.delayed)).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: deliveryMessages.actions.receive }),
    ).toBeInTheDocument();
  });
});

describe("DeliveryBlock latest delivery preview in the profile time zone", () => {
  it("follows the zone from the profile settings, not the Kyiv fallback", async () => {
    profileTimeZone = "America/New_York";
    renderWithProviders(<DeliveryBlock book={receivedBookAt("2026-02-10T03:00:00.000Z")} />);

    expect(await screen.findByText("9 лют. 2026 р.")).toBeInTheDocument();
  });
});

describe("DeliveryBlock history load error", () => {
  it("keeps the latest delivery and offers a local retry when the history fails to load", async () => {
    historyStatus = 500;
    renderWithProviders(<DeliveryBlock book={receivedBookAt("2026-02-10T03:00:00.000Z")} />);

    await userEvent.click(screen.getByRole("button", { name: deliveryMessages.history.show }));

    expect(await screen.findByRole("alert")).toHaveTextContent(deliveryMessages.history.error);
    expect(screen.getByText("Книгарня «Є»")).toBeInTheDocument();

    historyStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.summaryError.retry }));

    expect(await screen.findByText("Yakaboo")).toBeInTheDocument();
    expect(screen.queryByText(deliveryMessages.history.error)).not.toBeInTheDocument();
  });
});

describe("DeliveryBlock in transit without an order", () => {
  it("explains the missing order and leaves the order command to the ownership block", () => {
    renderWithProviders(
      <DeliveryBlock
        book={makeBookView({
          delivery: { active: null, latest: null, totalCount: 0 },
          ownershipStatus: "in_transit",
        })}
      />,
    );

    expect(screen.getByText(deliveryMessages.repair.text)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: deliveryMessages.repair.add }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: messages.books.ownershipActions.commands.startDelivery,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("DeliveryBlock with deliveries counted but no latest record", () => {
  it("offers to add the delivery details when the book is not in transit", () => {
    renderWithProviders(
      <DeliveryBlock
        book={makeBookView({
          delivery: { active: null, latest: null, totalCount: 2 },
          ownershipStatus: "owned",
        })}
      />,
    );

    expect(screen.getByText(deliveryMessages.repair.addHint)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: deliveryMessages.repair.add })).toBeInTheDocument();
    expect(screen.queryByText(deliveryMessages.repair.text)).not.toBeInTheDocument();
  });
});
