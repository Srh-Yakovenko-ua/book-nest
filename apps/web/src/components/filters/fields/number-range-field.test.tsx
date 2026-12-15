import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { RangeValue } from "@/lib/filters/range-validation";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { FilterSection } from "../filter-section";
import { NumberRangeField } from "./number-range-field";

const filters = messages.common.filters;
const EXTERNAL_RESET = "Скинути всі фільтри";
const SECTION_TITLE = "Сторінки";

function PagesRange({ onChange }: { onChange: (value: RangeValue<number>) => void }) {
  const [value, setValue] = useState<RangeValue<number>>({ from: null, to: null });

  return (
    <>
      <NumberRangeField
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        value={value}
      />
      <button onClick={() => setValue({ from: null, to: null })} type="button">
        {EXTERNAL_RESET}
      </button>
    </>
  );
}

function renderPagesRange() {
  const onChange = vi.fn<(value: RangeValue<number>) => void>();
  renderWithProviders(<PagesRange onChange={onChange} />);
  return {
    fromInput: screen.getByRole("textbox", { name: filters.rangeFrom }),
    onChange,
    toInput: screen.getByRole("textbox", { name: filters.rangeTo }),
  };
}

describe("NumberRangeField", () => {
  it("publishes a typed number", async () => {
    const { fromInput, onChange } = renderPagesRange();

    await userEvent.type(fromInput, "120");

    expect(onChange).toHaveBeenLastCalledWith({ from: 120, to: null });
  });

  it("keeps non-numeric text in the input and publishes NaN for that bound", async () => {
    const { fromInput, onChange } = renderPagesRange();

    await userEvent.type(fromInput, "abc");

    expect(fromInput).toHaveValue("abc");
    expect(onChange).toHaveBeenLastCalledWith({ from: Number.NaN, to: null });
  });

  it("flags only the non-numeric bound with the invalid number message", async () => {
    const { fromInput, toInput } = renderPagesRange();

    await userEvent.type(fromInput, "abc");

    expect(screen.getByText(filters.invalidNumber)).toBeInTheDocument();
    expect(fromInput).toHaveAttribute("aria-invalid", "true");
    expect(fromInput).toHaveAccessibleDescription(filters.invalidNumber);
    expect(toInput).not.toHaveAttribute("aria-invalid");
  });

  it("flags both bounds with the range error when the minimum exceeds the maximum", async () => {
    const { fromInput, toInput } = renderPagesRange();

    await userEvent.type(fromInput, "300");
    await userEvent.type(toInput, "100");

    expect(screen.getByText(filters.rangeError)).toBeInTheDocument();
    for (const input of [fromInput, toInput]) {
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveAccessibleDescription(filters.rangeError);
    }
  });

  it("drops the range error once the maximum is fixed", async () => {
    const { fromInput, toInput } = renderPagesRange();
    await userEvent.type(fromInput, "300");
    await userEvent.type(toInput, "100");

    await userEvent.clear(toInput);
    await userEvent.type(toInput, "500");

    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(fromInput).not.toHaveAttribute("aria-invalid");
    expect(toInput).not.toHaveAttribute("aria-invalid");
  });

  it("accepts equal bounds", async () => {
    const { fromInput, onChange, toInput } = renderPagesRange();

    await userEvent.type(fromInput, "200");
    await userEvent.type(toInput, "200");

    expect(onChange).toHaveBeenLastCalledWith({ from: 200, to: 200 });
    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(toInput).not.toHaveAttribute("aria-invalid");
  });

  it("accepts a range with only the minimum set", async () => {
    const { fromInput, onChange } = renderPagesRange();

    await userEvent.type(fromInput, "200");

    expect(onChange).toHaveBeenLastCalledWith({ from: 200, to: null });
    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(fromInput).not.toHaveAttribute("aria-invalid");
  });

  it("publishes 0 as zero rather than as an empty bound", async () => {
    const { fromInput, onChange } = renderPagesRange();

    await userEvent.type(fromInput, "0");

    expect(onChange).toHaveBeenLastCalledWith({ from: 0, to: null });
  });

  it("publishes null once the bound is cleared", async () => {
    const { fromInput, onChange } = renderPagesRange();
    await userEvent.type(fromInput, "120");

    await userEvent.clear(fromInput);

    expect(onChange).toHaveBeenLastCalledWith({ from: null, to: null });
  });

  it("empties both inputs and drops the error when the owner resets the value", async () => {
    const { fromInput, toInput } = renderPagesRange();
    await userEvent.type(fromInput, "120");
    await userEvent.type(toInput, "abc");

    await userEvent.click(screen.getByRole("button", { name: EXTERNAL_RESET }));

    expect(fromInput).toHaveValue("");
    expect(toInput).toHaveValue("");
    expect(screen.queryByText(filters.invalidNumber)).not.toBeInTheDocument();
  });

  it("flags an inverted range given by the owner", () => {
    renderWithProviders(<NumberRangeField onChange={vi.fn()} value={{ from: 300, to: 100 }} />);

    expect(screen.getByText(filters.rangeError)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: filters.rangeFrom })).toHaveAccessibleDescription(
      filters.rangeError,
    );
  });

  it("shows no error and flags no bound for an inverted range while disabled", () => {
    renderWithProviders(
      <NumberRangeField disabled onChange={vi.fn()} value={{ from: 300, to: 100 }} />,
    );

    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    for (const name of [filters.rangeFrom, filters.rangeTo]) {
      const input = screen.getByRole("textbox", { name });
      expect(input).toBeDisabled();
      expect(input).not.toHaveAttribute("aria-invalid");
      expect(input).not.toHaveAttribute("aria-describedby");
    }
  });

  it("leaves the enclosing filter section as the only group around both bounds", () => {
    renderWithProviders(
      <FilterSection title={SECTION_TITLE}>
        <NumberRangeField onChange={vi.fn()} value={{ from: 300, to: 100 }} />
      </FilterSection>,
    );

    const group = screen.getByRole("group");

    expect(group).toHaveAccessibleName(SECTION_TITLE);
    expect(within(group).getAllByRole("textbox")).toHaveLength(2);
  });
});
