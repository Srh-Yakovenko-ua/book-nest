import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { Segmented } from "./segmented";

const VIEW_OPTIONS = [
  { label: "Grid", value: "grid" },
  { label: "List", value: "list" },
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

  it("names every option and checks only the selected one", () => {
    renderSegmented({ value: "list" });

    expect(screen.getByRole("radio", { name: "Grid" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Table" })).not.toBeChecked();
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
