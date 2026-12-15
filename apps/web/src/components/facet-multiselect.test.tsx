import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { FacetOption, FacetOptionsStatus } from "./facet-multiselect";

import { FacetMultiselect } from "./facet-multiselect";

const filters = messages.common.filters;

type RenderOptions = {
  emptyText?: string;
  fallbackLabel?: (value: string) => string;
  hideSelection?: boolean;
  isSearching?: boolean;
  onOpenChange?: (open: boolean) => void;
  onRetry?: () => void;
  onValueChange?: (next: string[]) => void;
  options?: FacetOption[];
  resolveLabel?: (value: string) => string | undefined;
  status?: FacetOptionsStatus;
  value: string[];
};

async function openList() {
  await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));
  return screen.findByRole("listbox", { name: "Автори" });
}

function renderMultiselect({
  emptyText = "Нічого не знайдено",
  fallbackLabel,
  hideSelection,
  isSearching,
  onOpenChange,
  onRetry,
  onValueChange = vi.fn(),
  options = [
    { count: 3, label: "Френк Герберт", value: "author-1" },
    { count: 2, label: "Урсула Ле Гуїн", value: "author-2" },
    { count: 1, label: "Террі Пратчетт", value: "author-3" },
  ],
  resolveLabel,
  status,
  value,
}: RenderOptions) {
  renderWithProviders(
    <FacetMultiselect
      emptyText={emptyText}
      fallbackLabel={fallbackLabel}
      hideSelection={hideSelection}
      isSearching={isSearching}
      label="Автори"
      onOpenChange={onOpenChange}
      onRetry={onRetry}
      onValueChange={onValueChange}
      options={options}
      placeholder="Усі автори"
      resolveLabel={resolveLabel}
      searchingText="Шукаємо авторів…"
      searchPlaceholder="Пошук автора"
      selectedText={(count) => `Обрано: ${count}`}
      status={status}
      value={value}
    />,
  );
}

describe("FacetMultiselect", () => {
  it("names the trigger by its label and the count when several values are selected", () => {
    renderMultiselect({ value: ["author-1", "author-2"] });

    expect(screen.getByRole("button", { name: "Автори Обрано: 2" })).toBeInTheDocument();
  });

  it("names the trigger by the option label when exactly one value is selected", () => {
    renderMultiselect({ value: ["author-3"] });

    expect(screen.getByRole("button", { name: "Автори Террі Пратчетт" })).toBeInTheDocument();
  });

  it("names the trigger by its label and the placeholder when nothing is selected", () => {
    renderMultiselect({ value: [] });

    expect(screen.getByRole("button", { name: "Автори Усі автори" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Автори" })).not.toBeInTheDocument();
  });

  it("renders a chip per selected value and removes only that value on its button", async () => {
    const onValueChange = vi.fn();
    renderMultiselect({ onValueChange, value: ["author-1", "author-3"] });

    const chips = within(screen.getByRole("list", { name: "Автори" })).getAllByRole("listitem");
    expect(chips.map((chip) => chip.textContent)).toEqual(["Френк Герберт", "Террі Пратчетт"]);

    await userEvent.click(screen.getByRole("button", { name: "Прибрати Френк Герберт" }));

    expect(onValueChange).toHaveBeenCalledWith(["author-3"]);
  });

  it("lists the selected options first, keeping the original order of the rest", async () => {
    renderMultiselect({ value: ["author-3"] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));

    const listbox = await screen.findByRole("listbox", { name: "Автори" });
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Террі Пратчетт1", "Френк Герберт3", "Урсула Ле Гуїн2"]);
  });

  it("falls back to the resolver and then to the localized unavailable label for values missing from the options", () => {
    renderMultiselect({
      resolveLabel: (value) => (value === "author-9" ? "Анджей Сапковський" : undefined),
      value: ["author-9", "author-unknown"],
    });

    const chips = within(screen.getByRole("list", { name: "Автори" })).getAllByRole("listitem");
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "Анджей Сапковський",
      filters.unavailable.value,
    ]);
    expect(screen.queryByText("author-unknown")).not.toBeInTheDocument();
  });

  it("uses the resolved label in the trigger for a single value missing from the options", () => {
    renderMultiselect({ resolveLabel: () => "Анджей Сапковський", value: ["author-9"] });

    expect(screen.getByRole("button", { name: "Автори Анджей Сапковський" })).toBeInTheDocument();
  });

  it("labels the option list with the facet instead of a generic name", async () => {
    renderMultiselect({ value: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));

    expect(await screen.findByRole("listbox", { name: "Автори" })).toBeInTheDocument();
  });

  it("shows a count only on the options that carry one", async () => {
    renderMultiselect({
      options: [
        { count: 3, label: "Френк Герберт", value: "author-1" },
        { label: "Урсула Ле Гуїн", value: "author-2" },
      ],
      value: [],
    });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));

    const listbox = await screen.findByRole("listbox", { name: "Автори" });
    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Френк Герберт3", "Урсула Ле Гуїн"]);
  });

  it("marks only the selected option as checked in the open list", async () => {
    renderMultiselect({ value: ["author-2"] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));

    const listbox = await screen.findByRole("listbox", { name: "Автори" });
    expect(within(listbox).getByRole("option", { name: /Урсула Ле Гуїн/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(listbox).getByRole("option", { name: /Френк Герберт/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("keeps the selection inside the trigger when the chip list is hidden", () => {
    renderMultiselect({ hideSelection: true, value: ["author-1", "author-3"] });

    expect(screen.getByRole("button", { name: "Автори Обрано: 2" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Автори" })).not.toBeInTheDocument();
  });

  it("tells the caller when the list opens and when it closes", async () => {
    const onOpenChange = vi.fn();
    renderMultiselect({ onOpenChange, value: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));
    await screen.findByRole("listbox", { name: "Автори" });
    expect(onOpenChange.mock.calls).toEqual([[true]]);

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("listbox", { name: "Автори" })).not.toBeInTheDocument(),
    );
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("announces the search over the empty text while the open list waits", async () => {
    renderMultiselect({ isSearching: true, options: [], value: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));
    await screen.findByRole("listbox", { name: "Автори" });

    expect(screen.getByRole("status")).toHaveTextContent("Шукаємо авторів…");
  });

  it("announces the empty text when the open list has no options", async () => {
    renderMultiselect({ options: [], value: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));
    await screen.findByRole("listbox", { name: "Автори" });

    expect(screen.getByRole("status")).toHaveTextContent("Нічого не знайдено");
  });

  it("announces nothing once the list closes", async () => {
    renderMultiselect({ options: [], value: [] });

    await userEvent.click(screen.getByRole("button", { name: /^Автори/ }));
    await screen.findByRole("listbox", { name: "Автори" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("listbox", { name: "Автори" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("announces nothing while the list has never been opened", () => {
    renderMultiselect({ isSearching: true, options: [], value: [] });

    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("shows the loading notice in the popover, outside the option list, while the options are pending", async () => {
    renderMultiselect({ options: [], status: "pending", value: [] });

    const listbox = await openList();
    const popover = screen.getByRole("dialog");

    expect(within(popover).getByText(messages.common.loading)).toBeInTheDocument();
    expect(within(listbox).queryByText(messages.common.loading)).not.toBeInTheDocument();
  });

  it("shows no empty text while the options are pending", async () => {
    renderMultiselect({ emptyText: "Авторів ще немає", options: [], status: "pending", value: [] });

    await openList();
    const popover = screen.getByRole("dialog");

    expect(within(popover).queryByText("Авторів ще немає")).not.toBeInTheDocument();
  });

  it("shows the load error and Retry in the popover, outside the option list, when the options failed", async () => {
    renderMultiselect({ onRetry: vi.fn(), options: [], status: "error", value: [] });

    const listbox = await openList();
    const popover = screen.getByRole("dialog");

    expect(within(popover).getByText(filters.loadError)).toBeInTheDocument();
    expect(within(popover).getByRole("button", { name: filters.retry })).toBeInTheDocument();
    expect(within(listbox).queryByText(filters.loadError)).not.toBeInTheDocument();
    expect(within(listbox).queryByRole("button", { name: filters.retry })).not.toBeInTheDocument();
  });

  it("retries loading the options from the error notice", async () => {
    const onRetry = vi.fn();
    renderMultiselect({ onRetry, options: [], status: "error", value: [] });

    await openList();
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: filters.retry }),
    );

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("retries once on Enter from the keyboard without picking an option", async () => {
    const onRetry = vi.fn();
    const onValueChange = vi.fn();
    renderMultiselect({ onRetry, onValueChange, status: "error", value: [] });

    await openList();
    await userEvent.click(screen.getByPlaceholderText("Пошук автора"));
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("retries once on Space from the keyboard", async () => {
    const onRetry = vi.fn();
    renderMultiselect({ onRetry, status: "error", value: [] });

    await openList();
    await userEvent.click(screen.getByPlaceholderText("Пошук автора"));
    await userEvent.tab();
    await userEvent.keyboard(" ");

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows the empty-scope notice for an empty list when no empty text is given", async () => {
    renderWithProviders(
      <FacetMultiselect
        label="Автори"
        onValueChange={vi.fn()}
        options={[]}
        placeholder="Усі автори"
        searchPlaceholder="Пошук автора"
        selectedText={(count) => `Обрано: ${count}`}
        value={[]}
      />,
    );

    const listbox = await openList();

    expect(within(listbox).getByText(filters.emptyScope)).toBeInTheDocument();
  });

  it("shows the given empty text instead of the empty-scope notice", async () => {
    renderMultiselect({ emptyText: "Авторів ще немає", options: [], value: [] });

    const listbox = await openList();

    expect(within(listbox).getByText("Авторів ще немає")).toBeInTheDocument();
    expect(within(listbox).queryByText(filters.emptyScope)).not.toBeInTheDocument();
  });

  it("says nothing was found when the search matches no option", async () => {
    renderMultiselect({ emptyText: "Авторів ще немає", value: [] });

    const listbox = await openList();
    await userEvent.type(screen.getByPlaceholderText("Пошук автора"), "Толкін");

    expect(await within(listbox).findByText(filters.noResults)).toBeInTheDocument();
    expect(within(listbox).queryByText("Авторів ще немає")).not.toBeInTheDocument();
  });

  it("uses the fallback label for a value missing from the options and the resolver", () => {
    renderMultiselect({
      fallbackLabel: () => filters.unavailable.author,
      resolveLabel: (value) => (value === "author-9" ? "Анджей Сапковський" : undefined),
      value: ["author-9", "author-unknown"],
    });

    const chips = within(screen.getByRole("list", { name: "Автори" })).getAllByRole("listitem");
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "Анджей Сапковський",
      filters.unavailable.author,
    ]);
    expect(screen.queryByText("author-unknown")).not.toBeInTheDocument();
  });

  it("shows a zero count muted and no number for an option without a count", async () => {
    renderMultiselect({
      options: [
        { count: 0, label: "Террі Пратчетт", value: "author-3" },
        { label: "Урсула Ле Гуїн", value: "author-2" },
      ],
      value: [],
    });

    const listbox = await openList();

    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Террі Пратчетт0", "Урсула Ле Гуїн"]);
    expect(
      within(within(listbox).getByRole("option", { name: /Террі Пратчетт/ })).getByText("0"),
    ).toHaveClass("text-muted-foreground");
  });

  it("keeps an option with a zero count selectable", async () => {
    const onValueChange = vi.fn();
    renderMultiselect({
      onValueChange,
      options: [
        { count: 0, label: "Террі Пратчетт", value: "author-3" },
        { count: 2, label: "Урсула Ле Гуїн", value: "author-2" },
      ],
      value: [],
    });

    const listbox = await openList();
    await userEvent.click(within(listbox).getByRole("option", { name: /Террі Пратчетт/ }));

    expect(onValueChange).toHaveBeenCalledWith(["author-3"]);
  });

  it.each(["pending", "error"] as const)(
    "keeps the selected values removable while the options are %s",
    async (status) => {
      const onValueChange = vi.fn();
      renderMultiselect({
        onRetry: vi.fn(),
        onValueChange,
        options: [],
        resolveLabel: () => "Френк Герберт",
        status,
        value: ["author-1"],
      });

      await userEvent.click(screen.getByRole("button", { name: "Прибрати Френк Герберт" }));

      expect(onValueChange).toHaveBeenCalledWith([]);
    },
  );

  it("marks its trigger as a plain button so it never submits an enclosing form", () => {
    renderMultiselect({ value: [] });

    expect(screen.getByRole("button", { name: "Автори Усі автори" })).toHaveAttribute(
      "type",
      "button",
    );
  });

  it("shows the loading text for a selected value without a label while the options are pending", () => {
    renderMultiselect({
      fallbackLabel: () => filters.unavailable.author,
      options: [],
      resolveLabel: () => undefined,
      status: "pending",
      value: ["author-9"],
    });

    const chips = within(screen.getByRole("list", { name: "Автори" })).getAllByRole("listitem");
    expect(chips.map((chip) => chip.textContent)).toEqual([messages.common.loading]);
    expect(
      screen.getByRole("button", { name: `Автори ${messages.common.loading}` }),
    ).toBeInTheDocument();
  });

  it("shows the fallback label for a selected value without a label once the options failed", () => {
    renderMultiselect({
      fallbackLabel: () => filters.unavailable.author,
      onRetry: vi.fn(),
      options: [],
      resolveLabel: () => undefined,
      status: "error",
      value: ["author-9"],
    });

    const chips = within(screen.getByRole("list", { name: "Автори" })).getAllByRole("listitem");
    expect(chips.map((chip) => chip.textContent)).toEqual([filters.unavailable.author]);
    expect(
      screen.getByRole("button", { name: `Автори ${filters.unavailable.author}` }),
    ).toBeInTheDocument();
  });
});
