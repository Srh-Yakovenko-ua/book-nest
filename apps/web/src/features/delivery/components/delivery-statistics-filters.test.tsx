import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { DeliveryStatisticsQueryState } from "../model/statistics-params";

import { DeliveryStatisticsFilters } from "./delivery-statistics-filters";

const filterCopy = messages.common.filters;
const statisticsFilters = messages.delivery.statistics.filters;

const STORES = ["Yakaboo", "Book24"];

const STATE: DeliveryStatisticsQueryState = {
  budgetCurrency: null,
  compare: null,
  currency: null,
  from: "",
  includeCancelled: false,
  money: null,
  orderState: null,
  period: "this_year",
  store: "",
  to: "",
};

async function openSheet(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${filterCopy.trigger}`) }));
  return screen.findByRole("dialog", { name: filterCopy.title });
}

async function pickStore(store: string): Promise<void> {
  await userEvent.click(storePicker());
  await userEvent.click(await screen.findByRole("option", { name: store }));
}

function renderFilters({
  state = STATE,
  stores = STORES,
}: { state?: DeliveryStatisticsQueryState; stores?: readonly string[] } = {}) {
  const onApply = vi.fn();

  renderWithProviders(
    <DeliveryStatisticsFilters activeCount={0} onApply={onApply} state={state} stores={stores} />,
  );

  return { onApply };
}

function storePicker(): HTMLElement {
  return screen.getByRole("combobox", { name: statisticsFilters.store });
}

describe("DeliveryStatisticsFilters store", () => {
  it("commits the picked store on Apply", async () => {
    const { onApply } = renderFilters();
    const sheet = await openSheet();

    expect(storePicker()).toHaveTextContent(statisticsFilters.any);

    await pickStore("Yakaboo");

    expect(onApply).not.toHaveBeenCalled();

    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    expect(onApply).toHaveBeenCalledWith({
      currency: null,
      includeCancelled: false,
      orderState: null,
      store: "Yakaboo",
    });
  });

  it("replaces the first store with a second pick", async () => {
    const { onApply } = renderFilters();
    const sheet = await openSheet();

    await pickStore("Yakaboo");
    await pickStore("Book24");

    expect(storePicker()).toHaveTextContent("Book24");

    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ store: "Book24" }));
  });

  it("clears the picked store back to any store", async () => {
    const { onApply } = renderFilters({ state: { ...STATE, store: "Yakaboo" } });
    const sheet = await openSheet();

    await userEvent.click(within(sheet).getByRole("button", { name: messages.common.clear }));

    expect(storePicker()).toHaveTextContent(statisticsFilters.any);

    await userEvent.click(within(sheet).getByRole("button", { name: filterCopy.apply }));

    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ store: "" }));
  });

  it("disables the store picker while the period has no stores", async () => {
    renderFilters({ stores: [] });
    await openSheet();

    expect(storePicker()).toBeDisabled();
    expect(storePicker()).toHaveTextContent(statisticsFilters.storeEmpty);
  });

  it("keeps showing an applied store the period no longer lists", async () => {
    renderFilters({ state: { ...STATE, store: "Книгарня Є" }, stores: ["Yakaboo"] });
    await openSheet();

    expect(storePicker()).toHaveTextContent("Книгарня Є");

    await userEvent.click(storePicker());

    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Книгарня Є", "Yakaboo"]);
  });
});
