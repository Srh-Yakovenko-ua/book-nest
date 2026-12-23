import "@testing-library/jest-dom/vitest";

import type { DeliveryView } from "@app/shared";

import { defaultUserProfileSettings } from "@app/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { DeliveryDialog } from "./delivery-dialog";

const TODAY = new Date(2026, 7, 15, 9, 0, 0);
const TODAY_ISO = "2026-08-15";
const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const branch = messages.common.form.branch;
const form = messages.common.form;
const labels = messages.books.details.delivery.form;

const DELIVERY: DeliveryView = {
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
  status: "in_transit",
  storeName: "Yakaboo",
  trackingNumber: null,
  trackingUrl: null,
  updatedAt: "2026-06-01T10:00:00.000Z",
};

const fetchMock = vi.fn();
const onOpenChange = vi.fn();

async function confirmFreeDelivery() {
  await userEvent.click(freeCheckbox());
  const prompt = await screen.findByRole("alertdialog", { name: branch.freeDelivery.title });
  await userEvent.click(within(prompt).getByRole("button", { name: branch.confirm }));
  await waitFor(() => expect(freeCheckbox()).toBeChecked());
}

function freeCheckbox() {
  return screen.getByRole("checkbox", { name: new RegExp(labels.free) });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function priceInput() {
  return screen.getByLabelText(labels.price);
}

function renderCreate() {
  renderWithProviders(
    <DeliveryDialog
      book={makeBookView({ id: BOOK_ID })}
      mode="create"
      onOpenChange={onOpenChange}
      open
    />,
  );
}

function renderEdit() {
  renderWithProviders(
    <DeliveryDialog
      book={makeBookView({ id: BOOK_ID, ownershipStatus: "in_transit" })}
      delivery={DELIVERY}
      mode="edit"
      onOpenChange={onOpenChange}
      open
    />,
  );
}

function writePayloads(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => ["PATCH", "POST"].includes(String(init?.method).toUpperCase()))
    .map(([, init]) => JSON.parse(String(init?.body)));
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.setSystemTime(TODAY);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/books/purchase-stores")) return Promise.resolve(jsonResponse([]));
    if (url.includes("/api/profile/settings"))
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    if (url.includes("/deliveries") && method !== "GET")
      return Promise.resolve(
        jsonResponse(makeBookView({ id: BOOK_ID, ownershipStatus: "in_transit" })),
      );
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryDialog free delivery", () => {
  it("keeps the typed price when marking the delivery free is cancelled", async () => {
    renderCreate();
    await userEvent.type(priceInput(), "420");

    await userEvent.click(freeCheckbox());
    const prompt = await screen.findByRole("alertdialog", { name: branch.freeDelivery.title });
    await userEvent.click(within(prompt).getByRole("button", { name: branch.cancel }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(freeCheckbox()).not.toBeChecked();
    expect(priceInput()).toHaveValue(420);
    expect(priceInput()).toBeEnabled();
  });

  it("creates a free delivery without the price typed before", async () => {
    renderCreate();
    await userEvent.type(screen.getByLabelText(labels.storeName), "Yakaboo");
    await userEvent.type(priceInput(), "420");
    await confirmFreeDelivery();
    expect(priceInput()).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: labels.createSubmit }));

    await waitFor(() => expect(writePayloads()).toHaveLength(1));
    expect(writePayloads()).toEqual([
      { currency: "UAH", isFree: true, orderDate: TODAY_ISO, storeName: "Yakaboo" },
    ]);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("clears the saved price when an order turns free", async () => {
    renderEdit();
    await confirmFreeDelivery();

    await userEvent.click(screen.getByRole("button", { name: form.save }));

    await waitFor(() => expect(writePayloads()).toEqual([{ isFree: true, price: null }]));
  });
});

describe("DeliveryDialog edit", () => {
  it("keeps the save disabled until something changes", () => {
    renderEdit();

    expect(screen.getByRole("button", { name: form.save })).toBeDisabled();
    expect(screen.getByText(form.noChanges)).toBeInTheDocument();
  });

  it("sends only the changed fields and a cleared one as null", async () => {
    renderEdit();
    await userEvent.clear(screen.getByLabelText(labels.orderNumber));
    await userEvent.type(screen.getByLabelText(labels.trackingNumber), "2045");

    await userEvent.click(screen.getByRole("button", { name: form.save }));

    await waitFor(() =>
      expect(writePayloads()).toEqual([{ orderNumber: null, trackingNumber: "2045" }]),
    );
  });
});
