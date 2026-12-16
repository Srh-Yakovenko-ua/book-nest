import { afterEach, describe, expect, it, vi } from "vitest";

import { ChipGroup } from "@/components/ui/chip-group";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { QuickFiltersRow } from "./quick-filters-row";

const STATUS_OPTIONS = [
  { label: "Усі", value: "all" },
  { label: "Непрочитані", value: "unread" },
  { label: "Прочитані", value: "read" },
];

function statusRow({
  onValueChange = vi.fn(),
  value,
}: {
  onValueChange?: (value: string) => void;
  value: string;
}) {
  return (
    <>
      <input aria-label="Пошук" />
      <QuickFiltersRow>
        <ChipGroup
          label="Статус"
          mode="single"
          onValueChange={onValueChange}
          options={STATUS_OPTIONS}
          value={value}
        />
      </QuickFiltersRow>
    </>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("QuickFiltersRow", () => {
  it("shows the chips it wraps with the selection their group was given", () => {
    renderWithProviders(statusRow({ value: "unread" }));

    expect(screen.getByRole("radiogroup", { name: "Статус" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Усі" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Непрочитані" })).toBeChecked();
  });

  it("leaves the selection to the group's value when a chip is clicked", async () => {
    const onValueChange = vi.fn();
    renderWithProviders(statusRow({ onValueChange, value: "all" }));

    await userEvent.click(screen.getByRole("radio", { name: "Непрочитані" }));

    expect(onValueChange.mock.calls).toEqual([["unread"]]);
    expect(screen.getByRole("radio", { name: "Усі" })).toBeChecked();
  });

  it("keeps the focus where it is while it reveals a chip that turns on", async () => {
    const { rerender } = renderWithProviders(statusRow({ value: "all" }));
    const search = screen.getByRole("textbox", { name: "Пошук" });
    await userEvent.click(search);
    const scrollTo = vi.spyOn(Element.prototype, "scrollTo");

    rerender(statusRow({ value: "read" }));

    await waitFor(() => expect(scrollTo).toHaveBeenCalled());
    expect(search).toHaveFocus();
  });
});
