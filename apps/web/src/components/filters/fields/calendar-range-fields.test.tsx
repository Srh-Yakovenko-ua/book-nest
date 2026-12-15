import "@testing-library/jest-dom/vitest";
import { defaultUserProfileSettings } from "@app/shared";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RangeValue } from "@/lib/filters/range-validation";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { DateRangeField, YearRangeField } from "./calendar-range-fields";

const filters = messages.common.filters;
const TODAY = "2026-08-15";
const DAY_BEFORE_START = "понеділок, 10-е серпня 2026 р.";
const YEAR_PICKER_LABELS = {
  clear: "Очистити рік",
  next: "Наступні роки",
  prev: "Попередні роки",
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = String(input);
    if (url.includes("/api/profile/settings")) {
      return Promise.resolve(
        new Response(JSON.stringify(defaultUserProfileSettings), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function PublicationYears({
  initial,
  onChange,
}: {
  initial: RangeValue<number>;
  onChange: (value: RangeValue<number>) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <YearRangeField
      max={2026}
      min={1900}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      pickerLabels={YEAR_PICKER_LABELS}
      value={value}
    />
  );
}

function ReadingDates({
  initial,
  onChange,
}: {
  initial: RangeValue<string>;
  onChange: (value: RangeValue<string>) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <DateRangeField
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      today={TODAY}
      value={value}
    />
  );
}

describe("DateRangeField", () => {
  it("flags both bounds with the range error once the end is picked before the start", async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <ReadingDates initial={{ from: "2026-08-12", to: null }} onChange={onChange} />,
    );

    await userEvent.click(screen.getByRole("button", { name: filters.rangeTo }));
    const grid = await screen.findByRole("grid");
    await userEvent.click(within(grid).getByRole("button", { name: DAY_BEFORE_START }));

    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-08-12", to: "2026-08-10" });
    expect(screen.getByText(filters.rangeError)).toBeInTheDocument();
    for (const trigger of [
      screen.getByRole("button", { name: "Від, 12 серпня 2026" }),
      screen.getByRole("button", { name: "До, 10 серпня 2026" }),
    ]) {
      expect(trigger).toHaveAttribute("aria-invalid", "true");
      expect(trigger).toHaveAccessibleDescription(filters.rangeError);
    }
  });

  it("accepts the same day on both bounds", () => {
    renderWithProviders(
      <ReadingDates initial={{ from: "2026-08-12", to: "2026-08-12" }} onChange={vi.fn()} />,
    );

    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    for (const trigger of [
      screen.getByRole("button", { name: "Від, 12 серпня 2026" }),
      screen.getByRole("button", { name: "До, 12 серпня 2026" }),
    ]) {
      expect(trigger).not.toHaveAttribute("aria-invalid");
    }
  });

  it("accepts a range with only the start set", () => {
    renderWithProviders(
      <ReadingDates initial={{ from: "2026-08-12", to: null }} onChange={vi.fn()} />,
    );

    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Від, 12 серпня 2026" })).not.toHaveAttribute(
      "aria-invalid",
    );
  });
});

describe("YearRangeField", () => {
  it("flags both bounds with the range error when the start year is after the end year", () => {
    renderWithProviders(<PublicationYears initial={{ from: 2020, to: 2010 }} onChange={vi.fn()} />);

    expect(screen.getByText(filters.rangeError)).toBeInTheDocument();
    for (const trigger of [
      screen.getByRole("button", { name: `${filters.rangeFrom}, 2020` }),
      screen.getByRole("button", { name: `${filters.rangeTo}, 2010` }),
    ]) {
      expect(trigger).toHaveAttribute("aria-invalid", "true");
      expect(trigger).toHaveAccessibleDescription(filters.rangeError);
    }
  });

  it("accepts the same year picked for both bounds", async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <PublicationYears initial={{ from: 2018, to: null }} onChange={onChange} />,
    );

    await userEvent.click(screen.getByRole("button", { name: filters.rangeTo }));
    const yearGrid = await screen.findByRole("dialog");
    await userEvent.click(within(yearGrid).getByRole("button", { name: "2018" }));

    expect(onChange).toHaveBeenLastCalledWith({ from: 2018, to: 2018 });
    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${filters.rangeTo}, 2018` })).not.toHaveAttribute(
      "aria-invalid",
    );
  });

  it("accepts a range with only the start year set", () => {
    renderWithProviders(<PublicationYears initial={{ from: 2018, to: null }} onChange={vi.fn()} />);

    expect(screen.queryByText(filters.rangeError)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${filters.rangeFrom}, 2018` })).not.toHaveAttribute(
      "aria-invalid",
    );
  });
});
