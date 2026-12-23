import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeDeliveryOrderCardModel, makeDeliveryShipmentGroupModel } from "./delivery.fixtures";
import { OrderShipmentActionDialog } from "./order-shipment-action-dialog";

const shipment = makeDeliveryShipmentGroupModel({
  expectedDate: "2026-08-22",
  note: "Лишити у відділенні",
  serviceName: "Нова Пошта",
  status: "ordered",
  trackingNumber: "TTN-1",
  trackingUrl: "https://np.test/TTN-1",
});

const updatedOrder = {
  createdAt: "2026-08-01T10:00:00.000Z",
  currency: "UAH",
  deliveryPrice: null,
  derivedStatus: "shipped",
  discount: null,
  id: "order-1",
  isFree: false,
  items: [],
  note: null,
  orderDate: "2026-08-01",
  orderNumber: "QA-1",
  shipments: [],
  storeName: "Yakaboo",
  totalAmount: 480,
  updatedAt: "2026-08-01T10:00:00.000Z",
};

const recentStores = ["Yakaboo", "Книгарня Є", "Букініст"];

const TODAY = new Date(2026, 7, 17, 9, 0, 0);

const fetchMock = vi.fn();

let loadedOrder: unknown = updatedOrder;

function orderItem(id: string, price: null | number) {
  return {
    bookId: `book-${id}`,
    cancelledAt: null,
    cancelReason: null,
    id,
    orderId: "order-1",
    price,
    receivedAt: null,
    shipmentId: null,
  };
}

function renderEditOrder({ onOpenChange = vi.fn() }: { onOpenChange?: () => void } = {}) {
  return renderWithProviders(
    <OrderShipmentActionDialog
      action={{ kind: "edit-order", order: makeDeliveryOrderCardModel({ id: "order-1" }) }}
      onOpenChange={onOpenChange}
    />,
  );
}

function responseFor(url: string): unknown {
  if (url.includes("delivery-services/recent")) return [];
  if (url.includes("delivery-services")) {
    return { items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 };
  }
  if (url.includes("purchase-stores")) return recentStores;
  return loadedOrder;
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.setSystemTime(TODAY);
  loadedOrder = updatedOrder;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) =>
    Promise.resolve(
      new Response(JSON.stringify(responseFor(String(input))), {
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function patchBody(): unknown {
  const call = fetchMock.mock.calls.find(
    ([, init]) => (init as RequestInit | undefined)?.method === "PATCH",
  );
  return call === undefined ? undefined : JSON.parse(String((call[1] as RequestInit).body));
}

describe("OrderShipmentActionDialog edit-order", () => {
  it("picks the store from the recent-store suggestions instead of a bare text input", async () => {
    const onOpenChange = vi.fn();
    renderEditOrder({ onOpenChange });

    const storeField = await screen.findByLabelText("Магазин");
    expect(storeField).toHaveValue("Yakaboo");

    await userEvent.clear(storeField);
    await userEvent.type(storeField, "Книг");
    await userEvent.click(await screen.findByRole("option", { name: "Книгарня Є" }));

    expect(storeField).toHaveValue("Книгарня Є");

    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ storeName: "Книгарня Є" });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("prefills every order field from the loaded order, not from the card", async () => {
    loadedOrder = {
      ...updatedOrder,
      currency: "USD",
      deliveryPrice: 60,
      discount: 10,
      note: "Забрати після 18:00",
    };
    renderEditOrder();

    expect(await screen.findByLabelText("Коментар")).toHaveValue("Забрати після 18:00");
    expect(screen.getByLabelText("Вартість доставки")).toHaveValue(60);
    expect(screen.getByLabelText("Знижка")).toHaveValue(10);
    expect(screen.getByLabelText("Валюта")).toHaveTextContent("USD");
    expect(
      screen.getByRole("button", { name: "Дата замовлення, 1 серпня 2026" }),
    ).toHaveTextContent("1 серпня 2026");
  });

  it("saves the order date picked in the calendar", async () => {
    renderEditOrder();

    const dateField = await screen.findByRole("button", { name: "Дата замовлення, 1 серпня 2026" });
    await userEvent.click(dateField);
    await userEvent.click(await screen.findByRole("button", { name: /10-е серпня 2026/ }));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ orderDate: "2026-08-10" });
  });

  it("calculates the total itself while every book has a price", async () => {
    loadedOrder = {
      ...updatedOrder,
      deliveryPrice: 60,
      discount: 10,
      items: [orderItem("item-1", 100), orderItem("item-2", 50)],
      totalAmount: 200,
    };
    renderEditOrder();

    expect(await screen.findByText("Сплачено всього")).toBeInTheDocument();
    expect(screen.getByText("200 UAH")).toBeInTheDocument();
    expect(screen.queryByLabelText("Фінальна сума")).not.toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Знижка"));
    await userEvent.type(screen.getByLabelText("Знижка"), "20");
    expect(screen.getByText("190 UAH")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ currency: "UAH", discount: 20 });
  });

  it("asks for the total by hand while a book has no price", async () => {
    loadedOrder = {
      ...updatedOrder,
      items: [orderItem("item-1", 100), orderItem("item-2", null)],
      totalAmount: 250,
    };
    renderEditOrder();

    expect(await screen.findByLabelText("Фінальна сума")).toHaveValue(250);
    expect(screen.queryByText("Сплачено всього")).not.toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Фінальна сума"));
    await userEvent.type(screen.getByLabelText("Фінальна сума"), "300");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ currency: "UAH", totalAmount: 300 });
  });

  it("sends only the note of an order whose stored amounts would not pass today", async () => {
    loadedOrder = { ...updatedOrder, currency: null, totalAmount: null };
    renderEditOrder();

    await userEvent.type(await screen.findByLabelText("Коментар"), "Забрати після 18:00");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ note: "Забрати після 18:00" });
  });

  it("asks before marking an order with amounts free and restores everything on cancel", async () => {
    loadedOrder = { ...updatedOrder, deliveryPrice: 60 };
    renderEditOrder();
    const free = await screen.findByRole("checkbox", { name: /Отримано безкоштовно/ });

    await userEvent.click(free);
    const prompt = within(
      await screen.findByRole("alertdialog", {
        name: messages.common.form.branch.freeDelivery.title,
      }),
    );
    await userEvent.click(prompt.getByRole("button", { name: messages.common.form.branch.cancel }));

    expect(free).not.toBeChecked();
    expect(screen.getByLabelText("Вартість доставки")).toHaveValue(60);
    expect(screen.getByLabelText("Фінальна сума")).toHaveValue(480);
    expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled();
  });

  it("offers a retry inside the dialog when the order cannot be loaded", async () => {
    let isBroken = true;
    fetchMock.mockImplementation((input: RequestInfo | URL) =>
      Promise.resolve(
        new Response(JSON.stringify(responseFor(String(input))), {
          headers: { "Content-Type": "application/json" },
          status: isBroken && String(input).includes("/api/delivery/orders/") ? 404 : 200,
        }),
      ),
    );
    renderEditOrder();

    expect(await screen.findByText(messages.common.form.errors.load)).toBeInTheDocument();
    isBroken = false;
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(await screen.findByLabelText("Магазин")).toHaveValue("Yakaboo");
  });

  it("steps the money fields by a whole unit", async () => {
    loadedOrder = { ...updatedOrder, deliveryPrice: 65.5, discount: 230.04 };
    renderEditOrder();

    expect(await screen.findByLabelText("Знижка")).toHaveAttribute("step", "1");
    expect(screen.getByLabelText("Вартість доставки")).toHaveAttribute("step", "1");
    expect(screen.getByLabelText("Фінальна сума")).toHaveAttribute("step", "1");
  });

  it("refuses to save a discount that drives the total below zero", async () => {
    loadedOrder = {
      ...updatedOrder,
      items: [orderItem("item-1", 100)],
      totalAmount: 100,
    };
    renderEditOrder();

    await userEvent.clear(await screen.findByLabelText("Знижка"));
    await userEvent.type(screen.getByLabelText("Знижка"), "150");

    expect(screen.getByRole("alert")).toHaveTextContent("підсумок виходить від’ємним");

    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));
    expect(patchBody()).toBeUndefined();
  });

  it("refuses to save an emptied store", async () => {
    renderEditOrder();

    await userEvent.clear(await screen.findByLabelText("Магазин"));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    expect(screen.getByLabelText("Магазин")).toHaveAttribute("aria-invalid", "true");
    expect(patchBody()).toBeUndefined();
  });
});

describe("OrderShipmentActionDialog edit-shipment", () => {
  it("offers every dispatch detail the card shows, not just the tracking number", () => {
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{ kind: "edit-shipment", shipment }}
        onOpenChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Служба доставки")).toHaveValue("Нова Пошта");
    expect(screen.getByLabelText("Очікувана дата доставки")).toBeVisible();
    expect(screen.getByLabelText("Номер ТТН")).toHaveValue("TTN-1");
    expect(screen.getByLabelText("Посилання на відстеження")).toHaveValue("https://np.test/TTN-1");
    expect(screen.getByLabelText("Статус доставки")).toBeVisible();
    expect(screen.getByLabelText("Коментар")).toHaveValue("Лишити у відділенні");
  });

  it("saves an edited comment alone", async () => {
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{ kind: "edit-shipment", shipment }}
        onOpenChange={vi.fn()}
      />,
    );

    await userEvent.clear(screen.getByLabelText("Коментар"));
    await userEvent.type(screen.getByLabelText("Коментар"), "Дзвонити перед доставкою");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ note: "Дзвонити перед доставкою" });
  });

  it("clears a comment with null when it is emptied", async () => {
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{ kind: "edit-shipment", shipment }}
        onOpenChange={vi.fn()}
      />,
    );

    await userEvent.clear(screen.getByLabelText("Коментар"));
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ note: null });
  });

  it("sends the changed tracking number and closes once the server answers", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{ kind: "edit-shipment", shipment }}
        onOpenChange={onOpenChange}
      />,
    );

    await userEvent.clear(screen.getByLabelText("Номер ТТН"));
    await userEvent.type(screen.getByLabelText("Номер ТТН"), "TTN-2");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(patchBody()).toBeDefined());
    expect(patchBody()).toEqual({ trackingNumber: "TTN-2" });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("shows the pickup deadline it was opened with and has nothing to save", () => {
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{
          kind: "edit-shipment",
          shipment: { ...shipment, pickupUntil: "2026-08-25", status: "ready_for_pickup" },
        }}
        onOpenChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Зберігається до")).toHaveTextContent("25 серпня 2026");
    expect(screen.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled();
  });

  it("explains a broken tracking link at its field and sends nothing", async () => {
    renderWithProviders(
      <OrderShipmentActionDialog
        action={{ kind: "edit-shipment", shipment }}
        onOpenChange={vi.fn()}
      />,
    );
    const link = screen.getByLabelText("Посилання на відстеження");

    await userEvent.clear(link);
    await userEvent.type(link, "nova poshta");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    expect(
      await screen.findByText(messages.books.details.delivery.errors.trackingUrl),
    ).toBeInTheDocument();
    await waitFor(() => expect(link).toHaveFocus());
    expect(patchBody()).toBeUndefined();
  });
});
