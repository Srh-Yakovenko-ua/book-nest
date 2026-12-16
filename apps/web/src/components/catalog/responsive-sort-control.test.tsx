import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CollectionSortOption } from "./responsive-sort-control";

import { ResponsiveSortControl } from "./responsive-sort-control";

type BookSort = "created_desc" | "price_asc" | "title_asc";

const SORT_COPY = messages.common.collection.sort;
const PRICE_HINT = "Лише для однієї валюти";

const SORT_OPTIONS: readonly CollectionSortOption<BookSort>[] = [
  { label: "Назва від А до Я", mobileLabel: "Назва: А–Я", value: "title_asc" },
  { label: "Спершу нові", mobileLabel: "Додано: нові", value: "created_desc" },
  {
    disabledHint: PRICE_HINT,
    label: "Ціна від дешевших",
    mobileLabel: "Ціна: дешевші",
    value: "price_asc",
  },
];

async function finishSheetClose(sheet: HTMLElement) {
  await waitFor(() => expect(sheet).toHaveAttribute("data-state", "closed"));
  fireEvent.animationEnd(sheet);
}

function mobileTrigger(label = SORT_COPY.label) {
  return screen.getByRole("button", { name: new RegExp(`^${label}: `) });
}

async function openDesktopSelect() {
  await userEvent.click(screen.getByRole("combobox", { name: SORT_COPY.label }));
  return screen.findAllByRole("option");
}

async function openMobileSheet(trigger: HTMLElement) {
  await userEvent.click(trigger);
  return screen.findByRole("dialog", { name: SORT_COPY.sheetTitle });
}

function sortControl({
  label,
  onChange = vi.fn(),
  value = "created_desc",
}: {
  label?: string;
  onChange?: (value: BookSort) => void;
  value?: BookSort;
} = {}) {
  return (
    <ResponsiveSortControl
      defaultValue="created_desc"
      label={label}
      onChange={onChange}
      options={SORT_OPTIONS}
      value={value}
    />
  );
}

describe("ResponsiveSortControl desktop select", () => {
  it("lists the shared options in order, selects the current one and hints the disabled one", async () => {
    renderWithProviders(sortControl());

    const options = await openDesktopSelect();

    expect(options.map((option) => option.textContent)).toEqual([
      "Назва від А до Я",
      "Спершу нові",
      `Ціна від дешевших${PRICE_HINT}`,
    ]);
    expect(screen.getByRole("option", { name: "Спершу нові" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("option", { name: /^Ціна від дешевших/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("commits a chosen option once", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));

    await openDesktopSelect();
    await userEvent.click(screen.getByRole("option", { name: "Назва від А до Я" }));

    expect(onChange.mock.calls).toEqual([["title_asc"]]);
  });

  it("does not commit a disabled option", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));

    await openDesktopSelect();
    await userEvent.click(screen.getByRole("option", { name: /^Ціна від дешевших/ }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers no reset while the default sort is applied", () => {
    renderWithProviders(sortControl({ value: "created_desc" }));

    expect(screen.queryByRole("button", { name: SORT_COPY.reset })).not.toBeInTheDocument();
  });

  it("resets a changed sort to its default once", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange, value: "title_asc" }));

    await userEvent.click(screen.getByRole("button", { name: SORT_COPY.reset }));

    expect(onChange.mock.calls).toEqual([["created_desc"]]);
  });
});

describe("ResponsiveSortControl mobile sheet", () => {
  it("lists the shared options in order with short labels, the current one checked", async () => {
    renderWithProviders(sortControl());

    const sheet = within(await openMobileSheet(mobileTrigger()));

    expect(sheet.getAllByRole("radio").map((radio) => radio.getAttribute("value"))).toEqual([
      "title_asc",
      "created_desc",
      "price_asc",
    ]);
    expect(sheet.getByRole("radio", { name: "Назва: А–Я" })).not.toBeChecked();
    expect(sheet.getByRole("radio", { name: "Додано: нові" })).toBeChecked();
  });

  it("shows the disabled option with its hint and keeps it out of reach", async () => {
    renderWithProviders(sortControl());

    const sheet = within(await openMobileSheet(mobileTrigger()));

    expect(sheet.getByRole("radio", { name: /^Ціна: дешевші/ })).toBeDisabled();
    expect(sheet.getByText(PRICE_HINT)).toBeInTheDocument();
  });

  it("does not commit a disabled option", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));

    const sheet = within(await openMobileSheet(mobileTrigger()));
    await userEvent.click(sheet.getByRole("radio", { name: /^Ціна: дешевші/ }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits a chosen option once", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));

    const sheet = within(await openMobileSheet(mobileTrigger()));
    await userEvent.click(sheet.getByRole("radio", { name: "Назва: А–Я" }));

    expect(onChange.mock.calls).toEqual([["title_asc"]]);
  });

  it("closes after a choice and returns focus to its trigger", async () => {
    renderWithProviders(sortControl());
    const trigger = mobileTrigger();

    const sheet = await openMobileSheet(trigger);
    await userEvent.click(within(sheet).getByRole("radio", { name: "Назва: А–Я" }));
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog", { name: SORT_COPY.sheetTitle })).not.toBeInTheDocument();
  });

  it("commits nothing when closed without a choice and returns focus to its trigger", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));
    const trigger = mobileTrigger();

    const sheet = await openMobileSheet(trigger);
    await userEvent.click(within(sheet).getByRole("button", { name: SORT_COPY.close }));
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gives the options of two sort controls on one page distinct ids", async () => {
    renderWithProviders(
      <>
        {sortControl({ label: "Сортування книг" })}
        {sortControl({ label: "Сортування серій" })}
      </>,
    );
    const booksTrigger = mobileTrigger("Сортування книг");
    const seriesTrigger = mobileTrigger("Сортування серій");

    const booksSheet = await openMobileSheet(booksTrigger);
    const bookIds = within(booksSheet)
      .getAllByRole("radio")
      .map((radio) => radio.id);
    await userEvent.click(within(booksSheet).getByRole("button", { name: SORT_COPY.close }));
    await finishSheetClose(booksSheet);
    await waitFor(() => expect(booksTrigger).toHaveFocus());
    const seriesSheet = within(await openMobileSheet(seriesTrigger));
    const seriesIds = seriesSheet.getAllByRole("radio").map((radio) => radio.id);

    expect(seriesIds.filter((id) => bookIds.includes(id))).toEqual([]);
  });
});
