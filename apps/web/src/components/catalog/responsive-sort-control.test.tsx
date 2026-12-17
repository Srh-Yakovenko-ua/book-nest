import { afterEach, describe, expect, it, vi } from "vitest";

import { stubTextMetrics } from "@/features/quotes/model/quotes.fixtures";
import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CollectionSortOption } from "./responsive-sort-control";

import { ResponsiveSortControl } from "./responsive-sort-control";

type BookSort = "created_desc" | "price_asc" | "title_asc";

const SORT_COPY = messages.common.collection.sort;
const PRICE_HINT = "Лише для однієї валюти";
const PRICE_UNAVAILABLE = "Сортування «Ціна від дешевших» недоступне. Лише для однієї валюти.";
const TITLE_HINT = "Лише для книг із назвою";
const TITLE_UNAVAILABLE = "Сортування «Назва від А до Я» недоступне. Лише для книг із назвою.";
const OVERFLOWING_LABEL = { clientWidth: 120, scrollWidth: 320 } as const;

const TRIGGER_TEXT = {
  shown: { ignore: ".invisible, .sr-only" },
  spoken: { ignore: "[aria-hidden='true']" },
} as const;

const SORT_OPTIONS: readonly CollectionSortOption<BookSort>[] = [
  { label: "Назва від А до Я", mobileLabel: "Назва: А–Я", value: "title_asc" },
  {
    label: "Спершу нові",
    mobileLabel: "Додано: нові",
    triggerLabel: "Нові",
    value: "created_desc",
  },
  {
    disabledHint: PRICE_HINT,
    label: "Ціна від дешевших",
    mobileLabel: "Ціна: дешевші",
    value: "price_asc",
  },
];

const AVAILABLE_SORT_OPTIONS = SORT_OPTIONS.filter((option) => option.disabledHint === undefined);

const TWO_UNAVAILABLE_SORT_OPTIONS = SORT_OPTIONS.map((option) =>
  option.value === "title_asc" ? { ...option, disabledHint: TITLE_HINT } : option,
);

const PRICE_BETWEEN_SORT_OPTIONS: readonly CollectionSortOption<BookSort>[] = [
  { label: "Назва від А до Я", mobileLabel: "Назва: А–Я", value: "title_asc" },
  {
    disabledHint: PRICE_HINT,
    label: "Ціна від дешевших",
    mobileLabel: "Ціна: дешевші",
    value: "price_asc",
  },
  { label: "Спершу нові", mobileLabel: "Додано: нові", value: "created_desc" },
];

function desktopTrigger() {
  return screen.getByRole("combobox", { name: SORT_COPY.label });
}

async function finishSheetClose(sheet: HTMLElement) {
  await waitFor(() => expect(sheet).toHaveAttribute("data-state", "closed"));
  fireEvent.animationEnd(sheet);
}

async function holdArrowUntilFocused(
  user: ReturnType<typeof userEvent.setup>,
  key: "ArrowDown" | "ArrowUp",
  optionName: string,
) {
  await user.keyboard(`{${key}>}`);
  await waitFor(() => expect(screen.getByRole("radio", { name: optionName })).toHaveFocus());
  await user.keyboard(`{/${key}}`);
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
  options = SORT_OPTIONS,
  value = "created_desc",
}: {
  label?: string;
  onChange?: (value: BookSort) => void;
  options?: readonly CollectionSortOption<BookSort>[];
  value?: BookSort;
} = {}) {
  return (
    <ResponsiveSortControl
      defaultValue="created_desc"
      label={label}
      onChange={onChange}
      options={options}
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

describe("ResponsiveSortControl desktop trigger label", () => {
  let restoreMetrics: () => void = () => undefined;

  afterEach(() => {
    restoreMetrics();
    restoreMetrics = () => undefined;
  });

  it("shows the short label and keeps the full one for screen readers when it overflows", () => {
    restoreMetrics = stubTextMetrics(OVERFLOWING_LABEL);
    renderWithProviders(sortControl());

    const trigger = within(desktopTrigger());
    expect(trigger.getByText("Нові", TRIGGER_TEXT.shown)).toHaveAttribute("aria-hidden", "true");
    expect(trigger.getByText("Спершу нові", TRIGGER_TEXT.spoken)).toHaveClass("sr-only");
    expect(trigger.queryByText("Спершу нові", TRIGGER_TEXT.shown)).not.toBeInTheDocument();
  });

  it("shows only the full label when it fits", () => {
    renderWithProviders(sortControl());

    const trigger = within(desktopTrigger());
    const shown = trigger.getByText("Спершу нові", TRIGGER_TEXT.shown);
    expect(shown).toBe(trigger.getByText("Спершу нові", TRIGGER_TEXT.spoken));
    expect(trigger.queryByText("Нові")).not.toBeInTheDocument();
  });

  it("shows the full label when it overflows and the option has no short label", () => {
    restoreMetrics = stubTextMetrics(OVERFLOWING_LABEL);
    renderWithProviders(sortControl({ value: "title_asc" }));

    const trigger = within(desktopTrigger());
    expect(trigger.getByText("Назва від А до Я", TRIGGER_TEXT.shown)).toBeInTheDocument();
    expect(trigger.getByText("Назва від А до Я", TRIGGER_TEXT.spoken)).toHaveClass("sr-only");
  });

  it("still lists the full labels while the trigger shows a short one", async () => {
    restoreMetrics = stubTextMetrics(OVERFLOWING_LABEL);
    renderWithProviders(sortControl());
    expect(within(desktopTrigger()).getByText("Нові", TRIGGER_TEXT.shown)).toBeInTheDocument();

    const options = await openDesktopSelect();

    expect(options.map((option) => option.textContent)).toEqual([
      "Назва від А до Я",
      "Спершу нові",
      `Ціна від дешевших${PRICE_HINT}`,
    ]);
  });
});

describe("ResponsiveSortControl mobile sheet", () => {
  it("lists the shared options in order with short labels, the current one checked", async () => {
    renderWithProviders(sortControl());

    const sheet = within(await openMobileSheet(mobileTrigger()));

    expect(sheet.getAllByRole("radio")).toEqual([
      sheet.getByRole("radio", { name: "Назва: А–Я" }),
      sheet.getByRole("radio", { name: "Додано: нові" }),
      sheet.getByRole("radio", { name: "Ціна: дешевші" }),
    ]);
    expect(sheet.getByRole("radio", { name: "Назва: А–Я" })).not.toBeChecked();
    expect(sheet.getByRole("radio", { name: "Додано: нові" })).toBeChecked();
  });

  it("moves keyboard focus into the sheet when it opens", async () => {
    renderWithProviders(sortControl());
    mobileTrigger().focus();

    await userEvent.keyboard("{Enter}");
    const sheet = await screen.findByRole("dialog", { name: SORT_COPY.sheetTitle });

    await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true));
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

  it("moves focus with the arrow keys past an unavailable option without choosing or closing", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      sortControl({ onChange, options: PRICE_BETWEEN_SORT_OPTIONS, value: "title_asc" }),
    );
    const sheet = await openMobileSheet(mobileTrigger());
    within(sheet).getByRole("radio", { name: "Назва: А–Я" }).focus();

    await holdArrowUntilFocused(user, "ArrowDown", "Додано: нові");

    expect(onChange).not.toHaveBeenCalled();
    expect(sheet).toHaveAttribute("data-state", "open");
  });

  it("chooses the option reached with the arrow keys on Enter, closes and returns focus to its trigger", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(sortControl({ onChange }));
    const trigger = mobileTrigger();
    const sheet = await openMobileSheet(trigger);
    within(sheet).getByRole("radio", { name: "Додано: нові" }).focus();
    await holdArrowUntilFocused(user, "ArrowUp", "Назва: А–Я");
    expect(onChange).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onChange.mock.calls).toEqual([["title_asc"]]);
    expect(screen.queryByRole("dialog", { name: SORT_COPY.sheetTitle })).not.toBeInTheDocument();
  });

  it("chooses the option reached with the arrow keys on Space, closes and returns focus to its trigger", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(sortControl({ onChange }));
    const trigger = mobileTrigger();
    const sheet = await openMobileSheet(trigger);
    within(sheet).getByRole("radio", { name: "Додано: нові" }).focus();
    await holdArrowUntilFocused(user, "ArrowUp", "Назва: А–Я");
    expect(onChange).not.toHaveBeenCalled();

    await user.keyboard("[Space]");
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onChange.mock.calls).toEqual([["title_asc"]]);
    expect(screen.queryByRole("dialog", { name: SORT_COPY.sheetTitle })).not.toBeInTheDocument();
  });

  it("closes on Escape after arrow navigation without choosing and returns focus to its trigger", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(sortControl({ onChange }));
    const trigger = mobileTrigger();
    const sheet = await openMobileSheet(trigger);
    within(sheet).getByRole("radio", { name: "Додано: нові" }).focus();
    await holdArrowUntilFocused(user, "ArrowUp", "Назва: А–Я");

    await user.keyboard("{Escape}");
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: SORT_COPY.sheetTitle })).not.toBeInTheDocument();
  });

  it("closes without choosing when the current option is picked again", async () => {
    const onChange = vi.fn();
    renderWithProviders(sortControl({ onChange }));
    const trigger = mobileTrigger();

    const sheet = await openMobileSheet(trigger);
    await userEvent.click(within(sheet).getByRole("radio", { name: "Додано: нові" }));
    await finishSheetClose(sheet);

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog", { name: SORT_COPY.sheetTitle })).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("ResponsiveSortControl unavailable sorts", () => {
  it("describes the desktop trigger with why a sort is unavailable", () => {
    renderWithProviders(sortControl());

    expect(desktopTrigger()).toHaveAccessibleDescription(PRICE_UNAVAILABLE);
  });

  it("describes the mobile trigger with why a sort is unavailable", () => {
    renderWithProviders(sortControl());

    expect(mobileTrigger()).toHaveAccessibleDescription(PRICE_UNAVAILABLE);
  });

  it("adds why a sort is unavailable to the sheet description", async () => {
    renderWithProviders(sortControl());

    const sheet = await openMobileSheet(mobileTrigger());

    const description = `${SORT_COPY.sheetDescription} ${PRICE_UNAVAILABLE}`;
    expect(sheet).toHaveAccessibleDescription(description);
  });

  it("names the disabled sheet option by its label alone and describes it with its hint", async () => {
    renderWithProviders(sortControl());

    const sheet = within(await openMobileSheet(mobileTrigger()));

    expect(sheet.getByRole("radio", { name: "Ціна: дешевші" })).toHaveAccessibleDescription(
      PRICE_HINT,
    );
  });

  it("gives the available sheet options no description", async () => {
    renderWithProviders(sortControl());

    const sheet = within(await openMobileSheet(mobileTrigger()));

    expect(sheet.getByRole("radio", { name: "Назва: А–Я" })).not.toHaveAccessibleDescription();
    expect(sheet.getByRole("radio", { name: "Додано: нові" })).not.toHaveAccessibleDescription();
  });

  it("describes neither trigger when every sort is available", () => {
    renderWithProviders(sortControl({ options: AVAILABLE_SORT_OPTIONS }));

    expect(desktopTrigger()).not.toHaveAttribute("aria-describedby");
    expect(mobileTrigger()).not.toHaveAttribute("aria-describedby");
  });

  it("keeps the plain sheet description when every sort is available", async () => {
    renderWithProviders(sortControl({ options: AVAILABLE_SORT_OPTIONS }));

    const sheet = await openMobileSheet(mobileTrigger());

    expect(sheet).toHaveAccessibleDescription(SORT_COPY.sheetDescription);
  });

  it("describes every unavailable sort in option order", () => {
    renderWithProviders(sortControl({ options: TWO_UNAVAILABLE_SORT_OPTIONS }));

    const description = `${TITLE_UNAVAILABLE} ${PRICE_UNAVAILABLE}`;
    expect(desktopTrigger()).toHaveAccessibleDescription(description);
    expect(mobileTrigger()).toHaveAccessibleDescription(description);
  });
});
