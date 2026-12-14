import type { NoteCategory } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import { categorySelectionLabel } from "./notes-category-selection";

function labelFormatters() {
  return {
    custom: vi.fn((value: string) => `custom label ${value}`),
    standard: vi.fn((category: NoteCategory) => `standard label ${category}`),
  };
}

describe("categorySelectionLabel", () => {
  it("formats a standard value with the standard formatter", () => {
    const formatters = labelFormatters();

    expect(categorySelectionLabel("standard:plot", formatters)).toBe("standard label plot");
    expect(formatters.standard).toHaveBeenCalledWith("plot");
  });

  it("formats a custom value with the custom formatter", () => {
    const formatters = labelFormatters();

    expect(categorySelectionLabel("custom:Лор", formatters)).toBe("custom label Лор");
    expect(formatters.custom).toHaveBeenCalledWith("Лор");
  });

  it.each(["standard:nonsense", "plot"])("has no label for %s", (value) => {
    expect(categorySelectionLabel(value, labelFormatters())).toBeUndefined();
  });
});
