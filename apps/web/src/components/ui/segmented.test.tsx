import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { Segmented } from "./segmented";

const VIEW_OPTIONS = [
  { label: "Grid", value: "grid" },
  { label: "List", value: "list" },
  { label: "Table", value: "table" },
];

const HINTED_OPTIONS = [
  { hint: "Shows the books as cards", label: "Grid", value: "grid" },
  { hint: "Shows the books as rows", label: "List", value: "list" },
  { label: "Table", value: "table" },
];

function renderSegmented(overrides: Partial<ComponentProps<typeof Segmented>> = {}) {
  renderWithProviders(
    <Segmented
      label="View"
      onValueChange={vi.fn()}
      options={VIEW_OPTIONS}
      value="grid"
      {...overrides}
    />,
  );
}

describe("Segmented", () => {
  it("keeps the default size when no size is given", () => {
    renderSegmented();

    const group = screen.getByRole("radiogroup", { name: "View" });
    expect(group).toHaveAttribute("data-size", "default");
    expect(group).not.toHaveClass("h-10");
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    for (const radio of radios) expect(radio).toHaveClass("py-2");
  });

  it("fits a toolbar row when the size is toolbar", () => {
    renderSegmented({ size: "toolbar" });

    const group = screen.getByRole("radiogroup", { name: "View" });
    expect(group).toHaveAttribute("data-size", "toolbar");
    expect(group).toHaveClass("h-10", "shrink-0", "items-stretch");
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    for (const radio of radios) {
      expect(radio).toHaveClass("py-0");
      expect(radio).not.toHaveClass("py-2");
    }
  });

  it("gives every option a touch target height when the size is touch", () => {
    renderSegmented({ size: "touch" });

    const group = screen.getByRole("radiogroup", { name: "View" });
    expect(group).toHaveAttribute("data-size", "touch");
    expect(group).not.toHaveClass("h-10");
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    for (const radio of radios) {
      expect(radio).toHaveClass("min-h-11", "py-0");
      expect(radio).not.toHaveClass("py-2");
    }
  });

  it.each(["default", "toolbar"] as const)(
    "leaves the options without the touch height when the size is %s",
    (size) => {
      renderSegmented({ size });

      for (const radio of screen.getAllByRole("radio")) expect(radio).not.toHaveClass("min-h-11");
    },
  );

  it("names every option and checks only the selected one", () => {
    renderSegmented({ value: "list" });

    expect(screen.getByRole("radio", { name: "Grid" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Table" })).not.toBeChecked();
  });

  it.each([
    { name: "Grid", value: "grid" },
    { name: "List", value: "list" },
    { name: "Table", value: "table" },
  ])("marks the $name option with its value $value", ({ name, value }) => {
    renderSegmented();

    expect(screen.getByRole("radio", { name })).toHaveAttribute("data-value", value);
  });

  it("reports the value of an unselected option the user clicks", async () => {
    const onValueChange = vi.fn();
    renderSegmented({ onValueChange });

    await userEvent.click(screen.getByRole("radio", { name: "Table" }));

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("table");
  });

  it("stays silent when the user clicks the option that is already selected", async () => {
    const onValueChange = vi.fn();
    renderSegmented({ onValueChange });

    await userEvent.click(screen.getByRole("radio", { name: "Grid" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Grid" })).toBeChecked();
  });
});

describe("Segmented hints", () => {
  it("describes an option by its hint", () => {
    renderSegmented({ options: HINTED_OPTIONS });

    expect(screen.getByRole("radio", { name: "List" })).toHaveAccessibleDescription(
      "Shows the books as rows",
    );
  });

  it("leaves an option without a hint undescribed", () => {
    renderSegmented({ options: HINTED_OPTIONS });

    expect(screen.getByRole("radio", { name: "Table" })).not.toHaveAccessibleDescription();
  });

  it("shows the hint of an option in a tooltip on hover", async () => {
    renderSegmented({ options: HINTED_OPTIONS });

    await userEvent.hover(screen.getByRole("radio", { name: "List" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Shows the books as rows");
  });

  it("keeps the selected option with a hint switched on while its hint shows", async () => {
    renderSegmented({ options: HINTED_OPTIONS, value: "grid" });
    const selected = screen.getByRole("radio", { name: "Grid" });

    await userEvent.hover(selected);
    await screen.findByRole("tooltip");

    expect(selected).toHaveAttribute("data-state", "on");
    expect(selected).toBeChecked();
  });
});
