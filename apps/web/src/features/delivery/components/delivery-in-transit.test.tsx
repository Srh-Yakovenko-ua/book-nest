import "@testing-library/jest-dom/vitest";

import type {
  BookOrderItemRowShipmentView,
  BookOrderItemRowView,
  BookOrderView,
  InTransitQuickCounts,
  Nullable,
  ReceiveShipmentsPreviewItem,
} from "@app/shared";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { deliveryKeys, matchesDeliveryKey } from "../api/delivery-keys";
import { bookOrderQueryOptions } from "../api/use-book-order";
import { DeliveryInTransit } from "./delivery-in-transit";
import {
  makeDeliveryInTransitPage,
  makeDeliveryInTransitSummary,
  makeDeliveryItemRow,
  makeDeliveryItemRowShipment,
} from "./delivery.fixtures";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

const { toastMock } = vi.hoisted(() => ({
  toastMock: {
    dismiss: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("sonner", () => ({ toast: toastMock }));

const PARCEL = {
  travelling: "0b0f3a52-6a55-4a3c-9d0b-0f6d2c1a7e01",
  waiting: "0b0f3a52-6a55-4a3c-9d0b-0f6d2c1a7e02",
} as const;

const travellingParcel = makeDeliveryItemRowShipment({
  activeItemsCount: 3,
  id: PARCEL.travelling,
  status: "in_transit",
});

const waitingParcel = makeDeliveryItemRowShipment({
  activeItemsCount: 1,
  expectedDeliveryDate: null,
  id: PARCEL.waiting,
  pickupUntil: "2026-07-20",
  status: "ready_for_pickup",
  trackingNumber: null,
  trackingUrl: null,
});

const fetchMock = vi.fn();

let orderableTotal: number;
let respondToBooks: (url: string) => Promise<Response>;
let respondToList: (url: string) => Promise<Response> | Response;
let respondToOrder: (url: string) => Promise<Response>;
let respondToPreview: () => Promise<Response>;
let respondToQuickCounts: (url: string) => Promise<Response>;
let respondToReceive: () => Promise<Response>;
let respondToStatusChange: (url: string) => Promise<Response>;
let respondToSummary: () => Promise<Response>;

const QUICK_COUNTS: InTransitQuickCounts = {
  all: 4,
  delayed: 0,
  in_transit: 2,
  ordered: 1,
  ready_for_pickup: 1,
};

function asksForOrderableBooks(url: string): boolean {
  const params = new URL(url, "http://localhost").searchParams;
  const owners = params.getAll("owner");
  return (
    params.get("hasActiveOrder") === "false" &&
    params.get("pageSize") === "1" &&
    owners.length === 3 &&
    ["none", "want_to_buy", "in_transit"].every((owner) => owners.includes(owner))
  );
}

function bulkBar(): HTMLElement {
  return screen.getByRole("region", { name: "Групові дії" });
}

function chipNames(): string[] {
  return screen.getAllByRole("radio").map((chip) => chip.textContent ?? "");
}

async function confirmReceive(): Promise<void> {
  await userEvent.click(within(bulkBar()).getByRole("button", { name: "Отримати посилки" }));
  const confirm = within(await screen.findByRole("dialog")).getByRole("button", {
    name: "Отримати",
  });
  await waitFor(() => expect(confirm).toBeEnabled());
  await userEvent.click(confirm);
}

function deferred() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

async function enterSelection(): Promise<void> {
  await userEvent.click(await screen.findByRole("button", { name: "Вибрати" }));
}

function isStatusChange(url: string): boolean {
  return /\/api\/delivery\/shipments\/[^/]+\/(in-transit|ready-for-pickup)$/.test(url);
}

function itemRow(
  id: string,
  title: string,
  shipment: Nullable<BookOrderItemRowShipmentView>,
): BookOrderItemRowView {
  const base = makeDeliveryItemRow();
  return makeDeliveryItemRow({
    book: { ...base.book, id: `book-of-${id}`, title },
    id,
    shipment,
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listParams(): URLSearchParams {
  return new URL(listRequests().at(-1) ?? "", "http://localhost").searchParams;
}

function listRequests(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => /\/books\/in-transit(\?|$)/.test(url));
}

async function openOrderEditor(): Promise<void> {
  await userEvent.click(
    await screen.findByRole("button", { name: messages.delivery.card.orderActionsAria }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: messages.delivery.card.editOrder }),
  );
}

function orderableBooksPage(total: number) {
  return { items: [], page: 1, pagesCount: total, pageSize: 1, totalCount: total };
}

function orderDetail(storeName: string): BookOrderView {
  return {
    createdAt: "2026-07-05T10:00:00.000Z",
    currency: "UAH",
    deliveryPrice: null,
    derivedStatus: "active",
    discount: null,
    id: "order-1",
    isFree: false,
    items: [],
    note: null,
    orderDate: "2026-07-05",
    orderNumber: "ORD-10241",
    shipments: [],
    storeName,
    totalAmount: 480,
    updatedAt: "2026-07-05T10:00:00.000Z",
  };
}

function parcelCheckbox(title: string): HTMLElement {
  return screen.getByRole("checkbox", { name: new RegExp(`^Вибрати посилку: .*${title}`) });
}

function quickCountsRequests(): URLSearchParams[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("/in-transit/quick-counts"))
    .map((url) => new URL(url, "http://localhost").searchParams);
}

function readyParcel(shipmentId: string): ReceiveShipmentsPreviewItem {
  return {
    activeBookCount: 1,
    contentsDigest: `digest-of-${shipmentId}`,
    label: "NP-1",
    shipmentId,
    status: "ready",
  };
}

function receiveBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith("/api/delivery/shipments/receive"))
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function receivePreview(items: ReceiveShipmentsPreviewItem[]): Promise<Response> {
  const readyCount = items.filter(({ status }) => status === "ready").length;
  return Promise.resolve(
    jsonResponse({ activeBookCount: readyCount, eligibleShipmentCount: readyCount, items }),
  );
}

function renderPage(searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <DeliveryInTransit />
    </NuqsTestingAdapter>,
  );
}

function selectAllCheckbox(): HTMLElement {
  return screen.getByRole("checkbox", { name: /завантажен/ });
}

function statusChangeRequests(): string[] {
  return fetchMock.mock.calls.map(([url]) => String(url)).filter(isStatusChange);
}

function summaryRequests(): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes("/in-transit/summary"));
}

function summaryWithActiveOrders(): Promise<Response> {
  return Promise.resolve(jsonResponse(makeDeliveryInTransitSummary({ activeOrdersCount: 2 })));
}

beforeEach(() => {
  orderableTotal = 3;
  respondToBooks = () => Promise.resolve(jsonResponse(orderableBooksPage(orderableTotal)));
  respondToList = () =>
    jsonResponse(
      makeDeliveryInTransitPage([
        itemRow("item-1", "Таємна історія", travellingParcel),
        itemRow("item-2", "Амадока", travellingParcel),
        itemRow("item-3", "Нічний цирк", waitingParcel),
        itemRow("item-4", "Місто", null),
      ]),
    );

  respondToOrder = (url) => Promise.reject(new Error(`unexpected ${url}`));
  respondToPreview = () =>
    receivePreview([readyParcel(PARCEL.travelling), readyParcel(PARCEL.waiting)]);
  respondToReceive = () => Promise.reject(new Error("unexpected receive"));
  respondToQuickCounts = () => Promise.resolve(jsonResponse(QUICK_COUNTS));
  respondToStatusChange = (url) => Promise.reject(new Error(`unexpected ${url}`));
  respondToSummary = () => Promise.resolve(jsonResponse(makeDeliveryInTransitSummary()));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/in-transit/summary")) return respondToSummary();
    if (url.includes("/in-transit/quick-counts")) return respondToQuickCounts(url);
    if (url.includes("/in-transit/impact")) return Promise.resolve(jsonResponse({ items: [] }));
    if (url.endsWith("/shipments/receive-preview")) return respondToPreview();
    if (url.endsWith("/shipments/receive")) return respondToReceive();
    if (url.endsWith(`/shipments/${PARCEL.waiting}/receive`)) {
      return Promise.resolve(jsonResponse(orderDetail("Yakaboo")));
    }
    if (url.includes("/api/delivery/orders/order-1")) return respondToOrder(url);
    if (url.includes("/purchase-stores")) return Promise.resolve(jsonResponse([]));
    if (url.startsWith("/api/books?")) return respondToBooks(url);
    if (isStatusChange(url)) return respondToStatusChange(url);
    if (url.includes("/in-transit")) return Promise.resolve(respondToList(url));
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryInTransit on a clean account", () => {
  beforeEach(() => {
    orderableTotal = 0;
    respondToList = () => jsonResponse(makeDeliveryInTransitPage([]));
  });

  it("opens the wishlist create form before any order form", async () => {
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: messages.delivery.actions.addToWishlist }),
    );

    expect(routerPush).toHaveBeenCalledWith("/books/new?ownershipStatus=want_to_buy");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("hides the summary cards and the attention and next shipment panels", async () => {
    renderPage();

    await screen.findByRole("button", { name: messages.delivery.actions.addToWishlist });

    expect(screen.queryByText(messages.delivery.summary.activeOrders)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.attention.title)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.nextShipment.title)).not.toBeInTheDocument();
  });

  it("drops the header add-order action while no book can be ordered", async () => {
    renderPage();

    await screen.findByRole("button", { name: messages.delivery.actions.addToWishlist });

    expect(
      screen.queryByRole("button", { name: messages.delivery.actions.addOrder }),
    ).not.toBeInTheDocument();
  });

  it("drops a create-order link no book can satisfy and offers the wishlist instead", async () => {
    const updates: URLSearchParams[] = [];
    renderPage("?createOrder=1", (event) => {
      updates.push(event.searchParams);
    });

    expect(await screen.findByText(messages.delivery.states.noOrderable.title)).toBeInTheDocument();
    await waitFor(() => expect(updates.at(-1)?.get("createOrder")).toBeNull());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("DeliveryInTransit when every book in the library is already owned", () => {
  it("offers the wishlist instead of the books-in-transit empty state", async () => {
    respondToList = () => jsonResponse(makeDeliveryInTransitPage([]));
    respondToBooks = (url) =>
      Promise.resolve(jsonResponse(orderableBooksPage(asksForOrderableBooks(url) ? 0 : 4)));

    renderPage();

    expect(await screen.findByText(messages.delivery.states.noOrderable.title)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.delivery.actions.addToWishlist }),
    ).toBeInTheDocument();
  });
});

describe("DeliveryInTransit header add-order action", () => {
  it("stays busy and disabled while the orderable books are being counted", async () => {
    respondToBooks = () => new Promise<Response>(() => undefined);

    renderPage();

    const addOrder = await screen.findByRole("button", {
      name: messages.delivery.actions.addOrder,
    });
    expect(addOrder).toHaveAttribute("aria-busy", "true");
    expect(addOrder).toBeDisabled();
  });

  it("opens the order form on the first click once a book can be ordered", async () => {
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { busy: false, name: messages.delivery.actions.addOrder }),
    );

    expect(
      await screen.findByRole("dialog", { name: messages.delivery.createOrder.title }),
    ).toBeInTheDocument();
  });

  it("still opens the order form when the orderable books could not be counted", async () => {
    respondToBooks = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));

    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { busy: false, name: messages.delivery.actions.addOrder }),
    );

    expect(
      await screen.findByRole("dialog", { name: messages.delivery.createOrder.title }),
    ).toBeInTheDocument();
  });

  it("sends the empty picker's add-book action to the wishlist create form", async () => {
    renderPage();
    await userEvent.click(
      await screen.findByRole("button", { busy: false, name: messages.delivery.actions.addOrder }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: messages.delivery.createOrder.books.add }),
    );

    await userEvent.click(
      await screen.findByRole("button", {
        name: messages.delivery.createOrder.bookPicker.noBooks.cta,
      }),
    );

    expect(routerPush).toHaveBeenCalledWith("/books/new?ownershipStatus=want_to_buy");
  });
});

describe("DeliveryInTransit create-order link", () => {
  it("opens the order form without a click once a book can be ordered", async () => {
    renderPage("?createOrder=1");

    expect(
      await screen.findByRole("dialog", { name: messages.delivery.createOrder.title }),
    ).toBeInTheDocument();
  });

  it("drops the request as soon as the form opens and keeps the form", async () => {
    const updates: URLSearchParams[] = [];
    renderPage("?createOrder=1", (event) => {
      updates.push(event.searchParams);
    });
    await screen.findByRole("dialog", { name: messages.delivery.createOrder.title });

    await waitFor(() => expect(updates.at(-1)?.get("createOrder")).toBeNull());
    expect(
      screen.getByRole("dialog", { name: messages.delivery.createOrder.title }),
    ).toBeInTheDocument();
  });

  it("drops the request from the url when the opened order form closes on Escape", async () => {
    const updates: URLSearchParams[] = [];
    renderPage("?createOrder=1", (event) => {
      updates.push(event.searchParams);
    });
    await screen.findByRole("dialog", { name: messages.delivery.createOrder.title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(updates.at(-1)?.get("createOrder")).toBeNull();
  });

  it("drops the request without a form when the orderable books could not be counted", async () => {
    respondToBooks = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    const updates: URLSearchParams[] = [];
    renderPage("?createOrder=1", (event) => {
      updates.push(event.searchParams);
    });

    await waitFor(() => expect(updates.at(-1)?.get("createOrder")).toBeNull());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("DeliveryInTransit selection", () => {
  it("leaves only the add-order action in the page header", async () => {
    renderPage();

    expect(await screen.findByRole("button", { name: "Додати замовлення" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Позначити всі як отримані" }),
    ).not.toBeInTheDocument();
  });

  it("gives every active parcel a checkbox and the books without a parcel none", async () => {
    renderPage();
    await enterSelection();

    expect(await screen.findByText("Ще не відправлено")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(selectAllCheckbox()).toBeInTheDocument();
    expect(parcelCheckbox("Посилка 1")).toBeInTheDocument();
    expect(parcelCheckbox("Посилка 2")).toBeInTheDocument();
  });

  it("picks the parcels of one order independently", async () => {
    renderPage();
    await enterSelection();

    await userEvent.click(parcelCheckbox("Посилка 1"));

    expect(parcelCheckbox("Посилка 1")).toBeChecked();
    expect(parcelCheckbox("Посилка 2")).not.toBeChecked();
    expect(within(bulkBar()).getByText("Вибрано посилок: 1")).toBeInTheDocument();
    expect(within(bulkBar()).getByText("Книг у посилках: 3")).toBeInTheDocument();
  });

  it("walks select-all-loaded from none through mixed to all and back", async () => {
    renderPage();
    await enterSelection();
    expect(selectAllCheckbox()).not.toBeChecked();

    await userEvent.click(parcelCheckbox("Посилка 1"));
    expect(selectAllCheckbox()).toBePartiallyChecked();

    await userEvent.click(selectAllCheckbox());
    expect(within(bulkBar()).getByText("Вибрано посилок: 2")).toBeInTheDocument();
    expect(within(bulkBar()).getByText("Книг у посилках: 4")).toBeInTheDocument();

    await userEvent.click(selectAllCheckbox());
    expect(parcelCheckbox("Посилка 1")).not.toBeChecked();
    expect(screen.queryByRole("region", { name: "Групові дії" })).not.toBeInTheDocument();
  });

  it("receives only the ready parcels with the contents the preview confirmed", async () => {
    respondToPreview = () =>
      receivePreview([
        readyParcel(PARCEL.travelling),
        { label: "NP-2", shipmentId: PARCEL.waiting, status: "already_received" },
      ]);
    respondToReceive = () =>
      Promise.resolve(jsonResponse({ receivedShipmentIds: [PARCEL.travelling], skipped: [] }));
    renderPage();
    await enterSelection();
    await userEvent.click(selectAllCheckbox());

    await confirmReceive();

    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Групові дії" })).not.toBeInTheDocument(),
    );
    expect(receiveBodies()).toEqual([
      {
        expectedContents: [
          { contentsDigest: `digest-of-${PARCEL.travelling}`, shipmentId: PARCEL.travelling },
        ],
        shipmentIds: [PARCEL.travelling],
      },
    ]);
  });

  it("keeps a parcel selected when its contents changed after the preview", async () => {
    respondToPreview = () => receivePreview([readyParcel(PARCEL.waiting)]);
    respondToReceive = () =>
      Promise.resolve(
        jsonResponse({
          receivedShipmentIds: [],
          skipped: [{ reason: "contents_changed", shipmentId: PARCEL.waiting }],
        }),
      );
    renderPage();
    await enterSelection();
    await userEvent.click(parcelCheckbox("Посилка 2"));

    await confirmReceive();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toastMock.info).toHaveBeenCalledWith("Жоден запис не змінено", expect.anything());
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(parcelCheckbox("Посилка 2")).toBeChecked();
  });

  it("proves a lost answer with a preview and never repeats the receive", async () => {
    respondToPreview = () => receivePreview([readyParcel(PARCEL.waiting)]);
    respondToReceive = () => {
      respondToPreview = () =>
        receivePreview([{ label: "NP-1", shipmentId: PARCEL.waiting, status: "already_received" }]);
      return Promise.reject(new TypeError("connection lost"));
    };
    renderPage();
    await enterSelection();
    await userEvent.click(parcelCheckbox("Посилка 2"));

    await confirmReceive();

    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Групові дії" })).not.toBeInTheDocument(),
    );
    expect(receiveBodies()).toHaveLength(1);
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("keeps the other parcels selected when one parcel is received on its own", async () => {
    renderPage();
    await enterSelection();
    await userEvent.click(parcelCheckbox("Посилка 1"));

    await userEvent.click(screen.getByRole("button", { name: "Позначити отриманою" }));
    await userEvent.click(await screen.findByRole("button", { name: "Позначити як отримані" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(parcelCheckbox("Посилка 1")).toBeChecked();
    expect(within(bulkBar()).getByText("Вибрано посилок: 1")).toBeInTheDocument();
  });

  it("keeps the single-parcel receive on the card itself", async () => {
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Позначити отриманою" }));

    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "1 книга буде позначена як отримана",
    );
  });

  it("keeps the parcels a new quick filter took off the page selected", async () => {
    renderPage();
    await enterSelection();
    await userEvent.click(selectAllCheckbox());

    respondToList = () =>
      jsonResponse(makeDeliveryInTransitPage([itemRow("item-3", "Нічний цирк", waitingParcel)]));
    await userEvent.click(screen.getByRole("radio", { name: /Готові до отримання/ }));

    expect(await within(bulkBar()).findByText("Поза завантаженими: 1")).toBeInTheDocument();
    expect(within(bulkBar()).getByText("Вибрано посилок: 2")).toBeInTheDocument();
    expect(within(bulkBar()).getByText("Кількість книг уточнюється")).toBeInTheDocument();
  });
});

describe("DeliveryInTransit quick filter counts", () => {
  it("puts the quick counts on the chips", async () => {
    renderPage();

    await waitFor(() =>
      expect(chipNames()).toEqual([
        "Усі4",
        "Очікують відправлення1",
        "В дорозі2",
        "Готові до отримання1",
        "Затримуються0",
      ]),
    );
  });

  it("shows no numbers before the first counts arrive", async () => {
    const pending = deferred();
    respondToQuickCounts = () => pending.promise;
    renderPage();

    await screen.findByText("Таємна історія");

    expect(chipNames()).toEqual([
      "Усі",
      "Очікують відправлення",
      "В дорозі",
      "Готові до отримання",
      "Затримуються",
    ]);

    pending.resolve(jsonResponse(QUICK_COUNTS));
    await waitFor(() => expect(chipNames()[0]).toBe("Усі4"));
  });

  it("keeps a chip at zero clickable", async () => {
    renderPage();

    const delayed = await screen.findByRole("radio", { name: /Затримуються/ });
    await waitFor(() => expect(delayed).toHaveTextContent("Затримуються0"));

    expect(delayed).toBeEnabled();
    await userEvent.click(delayed);
    expect(delayed).toBeChecked();
  });

  it("keeps the counts on screen while a search refetches them, then updates them", async () => {
    renderPage();
    await waitFor(() => expect(chipNames()[0]).toBe("Усі4"));

    const searched = deferred();
    respondToQuickCounts = () => searched.promise;
    await userEvent.type(screen.getByRole("textbox", { name: "Пошук доставок" }), "Амадока");

    await waitFor(() => expect(quickCountsRequests().at(-1)?.get("search")).toBe("Амадока"));
    expect(chipNames()[0]).toBe("Усі4");

    searched.resolve(
      jsonResponse({ all: 1, delayed: 0, in_transit: 1, ordered: 0, ready_for_pickup: 0 }),
    );

    await waitFor(() =>
      expect(chipNames()).toEqual([
        "Усі1",
        "Очікують відправлення0",
        "В дорозі1",
        "Готові до отримання0",
        "Затримуються0",
      ]),
    );
  });

  it("counts under the advanced filters the list uses", async () => {
    renderPage("?store=Yakaboo&structure=multiple_shipments");

    await waitFor(() => expect(quickCountsRequests()).not.toHaveLength(0));
    const [request] = quickCountsRequests();

    expect(request?.getAll("store")).toEqual(["Yakaboo"]);
    expect(request?.getAll("structure")).toEqual(["multiple_shipments"]);
    await waitFor(() => expect(chipNames()[0]).toBe("Усі4"));
  });

  it("never sends the selected quick filter with the counts", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("radio", { name: /В дорозі/ }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) => String(input).includes("filter=in_transit")),
      ).toBe(true),
    );

    expect(quickCountsRequests().every((params) => !params.has("filter"))).toBe(true);
    expect(quickCountsRequests().every((params) => !params.has("sort"))).toBe(true);
  });

  it("keeps the summary cards on the summary endpoint numbers", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/in-transit/summary")) {
        return Promise.resolve(
          jsonResponse(makeDeliveryInTransitSummary({ activeBooksCount: 9, orderedCount: 7 })),
        );
      }
      if (url.includes("/in-transit/quick-counts")) return respondToQuickCounts(url);
      if (url.includes("/in-transit/impact")) return Promise.resolve(jsonResponse({ items: [] }));
      if (url.includes("/in-transit")) return Promise.resolve(respondToList(url));
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    renderPage();

    expect((await screen.findAllByText(/7 очікують відправлення/)).length).toBeGreaterThan(0);
    await waitFor(() => expect(chipNames()[1]).toBe("Очікують відправлення1"));
  });
});

describe("DeliveryInTransit endless scrolling", () => {
  const viewport = mockIntersectionObserver();

  function respondWithTwoPages(failSecondPage: () => boolean) {
    respondToList = (url) => {
      if (!url.includes("pageNumber=2")) {
        return jsonResponse(
          makeDeliveryInTransitPage([itemRow("item-1", "Таємна історія", travellingParcel)], {
            pagesCount: 2,
            totalCount: 2,
          }),
        );
      }
      if (failSecondPage()) throw new Error("network is down");
      return jsonResponse(
        makeDeliveryInTransitPage([itemRow("item-5", "Дюна", waitingParcel)], {
          page: 2,
          pagesCount: 2,
          totalCount: 2,
        }),
      );
    };
  }

  it("loads the next page once the sentinel reaches the viewport", async () => {
    respondWithTwoPages(() => false);
    renderPage();

    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();
    expect(screen.queryByText("Дюна")).not.toBeInTheDocument();
    expect(listRequests()).toHaveLength(1);

    viewport.enterViewport();

    expect(await screen.findByText("Дюна")).toBeInTheDocument();
    expect(screen.getByText("Таємна історія")).toBeInTheDocument();
  });

  it("asks for nothing more once the last page is loaded", async () => {
    respondWithTwoPages(() => false);
    renderPage();

    await screen.findByText("Таємна історія");
    viewport.enterViewport();
    await screen.findByText("Дюна");

    viewport.enterViewport();

    expect(listRequests()).toHaveLength(2);
  });

  it("stops at a retry when the next page fails and recovers on click", async () => {
    let isBroken = true;
    respondWithTwoPages(() => isBroken);
    renderPage();

    await screen.findByText("Таємна історія");
    viewport.enterViewport();

    const retry = await screen.findByRole("button", { name: "Спробувати ще раз" });
    expect(
      within(screen.getByRole("alert")).getByText("Не вдалося завантажити ще замовлення"),
    ).toBeInTheDocument();

    isBroken = false;
    await userEvent.click(retry);

    expect(await screen.findByText("Дюна")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("DeliveryInTransit refetch failure", () => {
  it("keeps the loaded books and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderPage();
    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();

    respondToList = () => jsonResponse({}, 500);
    await act(() => queryClient.invalidateQueries({ predicate: matchesDeliveryKey }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByText("Таємна історія")).toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.states.error.title)).not.toBeInTheDocument();
  });
});

describe("DeliveryInTransit order editor", () => {
  it("fills the editor from the server once the cached order went out of date", async () => {
    const { queryClient } = renderPage();
    const order = bookOrderQueryOptions("order-1");
    queryClient.setQueryDefaults(order.queryKey, { gcTime: Infinity });
    queryClient.setQueryData(order.queryKey, orderDetail("Old Store"));
    await act(() => queryClient.invalidateQueries({ queryKey: order.queryKey }));
    respondToOrder = () => Promise.resolve(jsonResponse(orderDetail("New Store")));

    await openOrderEditor();

    const editor = await screen.findByRole("dialog", { name: messages.delivery.manage.editOrder });
    expect(within(editor).getByLabelText(messages.delivery.manage.store)).toHaveValue("New Store");
  });

  it("reports a failed order load instead of opening the editor", async () => {
    respondToOrder = () => Promise.resolve(jsonResponse({}, 500));
    renderPage();

    await openOrderEditor();

    await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByRole("dialog", { name: messages.delivery.manage.editOrder }),
    ).not.toBeInTheDocument();
  });
});

describe("DeliveryInTransit shipment next step", () => {
  const card = messages.delivery.card;

  it("ignores a second click while the status change is in flight", async () => {
    respondToStatusChange = () => deferred().promise;
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: card.markReadyForPickupCompact }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: card.markReadyForPickupCompact })).toBeDisabled(),
    );
    await userEvent.click(screen.getByRole("button", { name: card.markReadyForPickupCompact }));

    expect(statusChangeRequests()).toHaveLength(1);
  });

  it("stays disabled until the refreshed list shows the new status", async () => {
    const arrivedParcel: BookOrderItemRowShipmentView = {
      ...travellingParcel,
      status: "ready_for_pickup",
    };
    const statusChange = deferred();
    respondToStatusChange = () => statusChange.promise;
    renderPage();
    const arrival = await screen.findByRole("button", { name: card.markReadyForPickupCompact });
    const loadedListRequests = listRequests().length;
    const refreshedList = deferred();
    respondToList = () => refreshedList.promise;

    await userEvent.click(arrival);
    statusChange.resolve(jsonResponse(orderDetail("Yakaboo")));
    await waitFor(() => expect(listRequests()).toHaveLength(loadedListRequests + 1));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: card.markReadyForPickupCompact })).toBeDisabled(),
    );

    refreshedList.resolve(
      jsonResponse(
        makeDeliveryInTransitPage([
          itemRow("item-1", "Таємна історія", arrivedParcel),
          itemRow("item-2", "Амадока", arrivedParcel),
          itemRow("item-3", "Нічний цирк", waitingParcel),
          itemRow("item-4", "Місто", null),
        ]),
      ),
    );

    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { busy: false, name: card.receiveShipmentCompact }),
      ).toHaveLength(2),
    );
  });

  it("keeps every shipment with a status change in flight disabled", async () => {
    respondToList = () =>
      jsonResponse(
        makeDeliveryInTransitPage([
          itemRow("item-1", "Таємна історія", travellingParcel),
          itemRow(
            "item-5",
            "Дюна",
            makeDeliveryItemRowShipment({ id: "shipment-c", status: "ordered" }),
          ),
        ]),
      );
    respondToStatusChange = () => deferred().promise;
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: card.markReadyForPickupCompact }),
    );
    await userEvent.click(screen.getByRole("button", { name: card.markInTransitCompact }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: card.markInTransitCompact })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: card.markReadyForPickupCompact })).toBeDisabled();
  });

  it("says once that a status was saved when only the list refresh failed", async () => {
    toastMock.success.mockReturnValueOnce("saved-status");
    respondToStatusChange = () => Promise.resolve(jsonResponse(orderDetail("Yakaboo")));
    renderPage();
    const arrival = await screen.findByRole("button", { name: card.markReadyForPickupCompact });

    respondToList = () => jsonResponse({}, 500);
    await userEvent.click(arrival);

    expect(await screen.findByText(messages.common.savedNotRefreshed)).toBeInTheDocument();
    expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument();
    await waitFor(() => expect(toastMock.dismiss).toHaveBeenCalledExactlyOnceWith("saved-status"));
    expect(statusChangeRequests()).toHaveLength(1);
  });

  it("marks the reading statistics stale once a shipment changes status", async () => {
    const statisticsKey = ["/api/statistics", "overview", { period: "year" }];
    respondToStatusChange = () => Promise.resolve(jsonResponse(orderDetail("Yakaboo")));
    const { queryClient } = renderPage();
    queryClient.setQueryDefaults(statisticsKey, { gcTime: Infinity });
    queryClient.setQueryData(statisticsKey, {});

    await userEvent.click(
      await screen.findByRole("button", { name: card.markReadyForPickupCompact }),
    );

    await waitFor(() => expect(queryClient.getQueryState(statisticsKey)?.isInvalidated).toBe(true));
  });
});

describe("DeliveryInTransit criteria reset", () => {
  beforeEach(() => {
    respondToSummary = summaryWithActiveOrders;
  });

  it("keeps the search on screen when the first load under a search fails", async () => {
    respondToList = () => jsonResponse({}, 500);
    renderPage("?q=Амадока");

    expect(await screen.findByText(messages.delivery.states.error.title)).toBeInTheDocument();
    const search = screen.getByRole("textbox", { name: messages.delivery.search.label });
    expect(search).toBeInTheDocument();
  });

  it("leaves the toolbar out when the first load without criteria fails", async () => {
    respondToList = () => jsonResponse({}, 500);
    renderPage();

    expect(await screen.findByText(messages.delivery.states.error.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: messages.delivery.search.label }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { action: "toolbar", label: messages.common.filters.clearAll },
    { action: "no-results state", label: messages.common.contentState.clearAllCriteria },
  ])("clears search and quick filter from the $action, keeping the sort", async ({ label }) => {
    respondToList = () => jsonResponse(makeDeliveryInTransitPage([]));
    renderPage("?q=Амадока&filter=delayed&sort=newest_orders");

    await userEvent.click(await screen.findByRole("button", { name: label }));

    await waitFor(() => expect(listParams().get("filter")).toBe("all"));
    expect(listParams().has("search")).toBe(false);
    expect(listParams().get("sort")).toBe("newest_orders");
  });

  it("offers only to clear the search when the search alone finds nothing", async () => {
    respondToList = () => jsonResponse(makeDeliveryInTransitPage([]));
    renderPage("?q=Амадока");

    const clearSearchLabel = messages.common.collection.search.clear;
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: clearSearchLabel })).toHaveLength(2),
    );
    expect(screen.getByText(messages.common.contentState.search.description)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.common.filters.clearAll }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.common.contentState.clearAllCriteria }),
    ).not.toBeInTheDocument();
  });

  it("shows the first-use empty state under a search once the summary confirms none", async () => {
    respondToSummary = () => Promise.resolve(jsonResponse(makeDeliveryInTransitSummary()));
    respondToList = () => jsonResponse(makeDeliveryInTransitPage([]));
    renderPage("?q=Амадока");

    expect(await screen.findByText(messages.delivery.states.empty.title)).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: messages.delivery.search.label }),
    ).toBeInTheDocument();
  });
});

describe("DeliveryInTransit summary failure", () => {
  beforeEach(() => {
    respondToSummary = () => Promise.resolve(jsonResponse({}, 500));
  });

  it("shows one summary error instead of zero cards while the list keeps working", async () => {
    renderPage();

    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.summaryError.title)).toHaveLength(1);
    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.summary.activeOrders)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.summary.ordersTotal)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.summary.expectedThisWeek)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.attention.allClear.title)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.attention.title)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.nextShipment.title)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.states.error.title)).not.toBeInTheDocument();
  });

  it("retries only the summary from the summary error", async () => {
    renderPage();

    const retry = await screen.findByRole("button", { name: messages.common.summaryError.retry });
    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();
    const listRequestsBefore = listRequests().length;
    respondToSummary = summaryWithActiveOrders;
    await userEvent.click(retry);

    expect(
      (await screen.findAllByText(messages.delivery.summary.activeOrders)).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
    expect(listRequests()).toHaveLength(listRequestsBefore);
  });

  it("puts one retry on a failed list and summary that refetches both", async () => {
    respondToList = () => jsonResponse({}, 500);
    const { queryClient } = renderPage();

    expect(await screen.findByText(messages.delivery.states.error.title)).toBeInTheDocument();
    await waitFor(() =>
      expect(queryClient.getQueryState(deliveryKeys.inTransit.summary)?.status).toBe("error"),
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: messages.delivery.states.error.retry });
    const listRequestsBefore = listRequests().length;
    const summaryRequestsBefore = summaryRequests().length;

    respondToList = () =>
      jsonResponse(
        makeDeliveryInTransitPage([itemRow("item-1", "Таємна історія", travellingParcel)]),
      );
    await userEvent.click(retry);

    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();
    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.states.error.title)).not.toBeInTheDocument();
    expect(listRequests()).toHaveLength(listRequestsBefore + 1);
    expect(summaryRequests()).toHaveLength(summaryRequestsBefore + 1);
  });
});

describe("DeliveryInTransit summary refetch failure", () => {
  beforeEach(() => {
    respondToSummary = () =>
      Promise.resolve(
        jsonResponse(makeDeliveryInTransitSummary({ activeBooksCount: 9, orderedCount: 7 })),
      );
  });

  it("keeps the last metrics with one refresh notice and retries only the summary", async () => {
    const { queryClient } = renderPage();
    expect((await screen.findAllByText(/7 очікують відправлення/)).length).toBeGreaterThan(0);
    expect(await screen.findByText("Таємна історія")).toBeInTheDocument();

    respondToSummary = () => Promise.resolve(jsonResponse({}, 500));
    await act(() => queryClient.invalidateQueries({ queryKey: deliveryKeys.inTransit.summary }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(screen.getAllByText(/7 очікують відправлення/).length).toBeGreaterThan(0);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.delivery.states.error.title)).not.toBeInTheDocument();

    const listRequestsBefore = listRequests().length;
    const summaryRequestsBefore = summaryRequests().length;
    respondToSummary = () =>
      Promise.resolve(
        jsonResponse(makeDeliveryInTransitSummary({ activeBooksCount: 9, orderedCount: 5 })),
      );
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect((await screen.findAllByText(/5 очікують відправлення/)).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument(),
    );
    expect(summaryRequests()).toHaveLength(summaryRequestsBefore + 1);
    expect(listRequests()).toHaveLength(listRequestsBefore);
  });
});
