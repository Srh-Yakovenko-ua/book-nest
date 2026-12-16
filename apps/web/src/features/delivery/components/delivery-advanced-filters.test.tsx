import "@testing-library/jest-dom/vitest";

import type { InTransitFacetsView } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { DeliveryAdvancedState } from "../model/in-transit-params";

import { DELIVERY_ADVANCED_EMPTY } from "../model/in-transit-params";
import { DeliveryAdvancedFilters } from "./delivery-advanced-filters";

const filterCopy = messages.common.filters;
const advancedCopy = messages.delivery.advancedFilters;

const FACETS: InTransitFacetsView = {
  services: [
    { count: 2, name: "Nova Poshta" },
    { count: 1, name: "Ukrposhta" },
  ],
  stores: [
    { count: 3, name: "Yakaboo" },
    { count: 1, name: "Book24" },
  ],
};

const fetchMock = vi.fn();

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status: 200,
  });
}

async function openPanel() {
  await userEvent.click(screen.getByRole("button", { name: /Фільтри/ }));
  return screen.getByRole("dialog");
}

function renderFilters(state: DeliveryAdvancedState = DELIVERY_ADVANCED_EMPTY) {
  const onApply = vi.fn();

  renderWithProviders(<DeliveryAdvancedFilters activeCount={0} onApply={onApply} state={state} />);

  return { onApply };
}

function section(panel: HTMLElement, title: string): HTMLElement {
  return within(panel).getByRole("group", { name: title });
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/delivery/books/in-transit/facets")) {
      return Promise.resolve(jsonResponse(FACETS));
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryAdvancedFilters", () => {
  it("keeps the draft to itself until the reader applies it", async () => {
    const { onApply } = renderFilters();
    const panel = await openPanel();

    await userEvent.click(within(panel).getByRole("button", { name: "Кілька посилок" }));

    expect(onApply).not.toHaveBeenCalled();

    await userEvent.click(within(panel).getByRole("button", { name: "Застосувати" }));

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ structure: ["multiple_shipments"] }),
    );
  });

  it("empties the draft on reset without applying anything", async () => {
    const { onApply } = renderFilters({ ...DELIVERY_ADVANCED_EMPTY, structure: ["no_shipment"] });
    const panel = await openPanel();

    expect(within(panel).getByRole("button", { name: "Ще без посилки" })).toHaveAttribute(
      "data-state",
      "on",
    );

    await userEvent.click(within(panel).getByRole("button", { name: "Скинути" }));

    expect(within(panel).getByRole("button", { name: "Ще без посилки" })).toHaveAttribute(
      "data-state",
      "off",
    );
    expect(onApply).not.toHaveBeenCalled();
  });

  it("drops an edited draft when the panel is closed and reopened", async () => {
    renderFilters();
    const panel = await openPanel();

    await userEvent.click(within(panel).getByRole("button", { name: "Одна посилка" }));
    await userEvent.keyboard("{Escape}");

    const reopened = await openPanel();

    expect(within(reopened).getByRole("button", { name: "Одна посилка" })).toHaveAttribute(
      "data-state",
      "off",
    );
  });

  it("locks the total range until exactly one currency is chosen", async () => {
    renderFilters();
    const panel = await openPanel();
    const total = section(panel, "Вартість замовлення");

    expect(within(total).getByLabelText("Вартість від")).toBeDisabled();
    expect(
      within(total).getByText("Оберіть одну валюту, щоб фільтрувати за вартістю."),
    ).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole("button", { name: "UAH" }));

    expect(within(total).getByLabelText("Вартість від")).toBeEnabled();

    await userEvent.click(within(panel).getByRole("button", { name: "EUR" }));

    expect(within(total).getByLabelText("Вартість від")).toBeDisabled();
  });

  it("carries the range straight through once a single currency gates it", async () => {
    const { onApply } = renderFilters({ ...DELIVERY_ADVANCED_EMPTY, currency: ["UAH"] });
    const panel = await openPanel();

    await userEvent.type(
      within(section(panel, "Вартість замовлення")).getByLabelText("Вартість від"),
      "100",
    );
    await userEvent.click(within(panel).getByRole("button", { name: "Застосувати" }));

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ currency: ["UAH"], priceMin: 100 }),
    );
  });

  it("refuses to apply a range that reads backwards", async () => {
    renderFilters();
    const panel = await openPanel();
    const books = section(panel, "Кількість книг");

    await userEvent.type(within(books).getByLabelText("Книг від"), "9");
    await userEvent.type(within(books).getByLabelText("Книг до"), "2");

    expect(within(panel).getByRole("button", { name: filterCopy.apply })).toBeDisabled();
    expect(within(books).getByText(filterCopy.rangeError)).toBeInTheDocument();
  });

  it("refuses to apply a book count that does not parse as a number", async () => {
    renderFilters();
    const panel = await openPanel();
    const books = section(panel, advancedCopy.sections.booksCount);

    await userEvent.type(within(books).getByLabelText(advancedCopy.booksCount.min), "abc");

    expect(within(panel).getByRole("button", { name: filterCopy.apply })).toBeDisabled();
    expect(within(books).getByText(filterCopy.invalidNumber)).toBeInTheDocument();
  });

  it("lets Apply through once a second currency locks an unparsable order total", async () => {
    renderFilters({ ...DELIVERY_ADVANCED_EMPTY, currency: ["UAH"] });
    const panel = await openPanel();
    const total = section(panel, advancedCopy.sections.orderTotal);

    await userEvent.type(within(total).getByLabelText(advancedCopy.orderTotal.min), "abc");

    expect(within(panel).getByRole("button", { name: filterCopy.apply })).toBeDisabled();

    await userEvent.click(within(panel).getByRole("button", { name: "EUR" }));

    expect(within(total).getByLabelText(advancedCopy.orderTotal.min)).toBeDisabled();
    expect(within(panel).getByRole("button", { name: filterCopy.apply })).toBeEnabled();
  });

  it("forgets the old order total once the draft leaves its single currency", async () => {
    const { onApply } = renderFilters({
      ...DELIVERY_ADVANCED_EMPTY,
      currency: ["UAH"],
      priceMax: 500,
      priceMin: 100,
    });
    const panel = await openPanel();
    const total = within(section(panel, advancedCopy.sections.orderTotal));

    await userEvent.click(within(panel).getByRole("button", { name: "EUR" }));

    expect(total.getByLabelText(advancedCopy.orderTotal.min)).toBeDisabled();
    expect(total.getByLabelText(advancedCopy.orderTotal.max)).toBeDisabled();
    expect(total.getByLabelText(advancedCopy.orderTotal.min)).toHaveValue("");
    expect(total.getByLabelText(advancedCopy.orderTotal.max)).toHaveValue("");

    await userEvent.click(within(panel).getByRole("button", { name: "EUR" }));

    expect(total.getByLabelText(advancedCopy.orderTotal.min)).toBeEnabled();
    expect(total.getByLabelText(advancedCopy.orderTotal.max)).toBeEnabled();
    expect(total.getByLabelText(advancedCopy.orderTotal.min)).toHaveValue("");
    expect(total.getByLabelText(advancedCopy.orderTotal.max)).toHaveValue("");

    await userEvent.click(within(panel).getByRole("button", { name: filterCopy.apply }));

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ currency: ["UAH"], priceMax: null, priceMin: null }),
    );
  });

  it("offers the stores and services the deliveries actually run through", async () => {
    renderFilters();
    const panel = await openPanel();

    await userEvent.click(
      within(section(panel, advancedCopy.sections.store)).getByRole("button", {
        name: `${advancedCopy.sections.store} ${advancedCopy.store.placeholder}`,
      }),
    );

    const yakaboo = await screen.findByRole("option", { name: /^Yakaboo/ });
    expect(within(yakaboo).getByText("3")).toBeInTheDocument();
    expect(
      within(screen.getByRole("option", { name: /^Book24/ })).getByText("1"),
    ).toBeInTheDocument();
  });
});
