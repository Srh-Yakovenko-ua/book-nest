import type { Nullable } from "@app/shared";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";
import type { RangeValue } from "@/lib/filters/range-validation";

import { FacetMultiselect } from "@/components/facet-multiselect";
import messages from "@/messages/uk.json";

import { FilterSection } from "../filter-section";
import { DateRangeField, YearRangeField } from "./calendar-range-fields";
import { NumberRangeField } from "./number-range-field";
import { PresenceFilterField } from "./presence-filter-field";

const FILTER_TEXT = messages.common.filters;

const AUTHOR_OPTIONS: FacetOption[] = [
  { count: 12, label: "Ursula K. Le Guin", value: "author-le-guin" },
  { count: 4, label: "Terry Pratchett", value: "author-pratchett" },
  { count: 0, label: "Neil Gaiman", value: "author-gaiman" },
];

const YEAR_PICKER_LABELS = messages.books.library.filters.yearPicker;

function DateRangeDemo({ initial }: { initial: RangeValue<string> }) {
  const [value, setValue] = useState(initial);
  return (
    <FilterSection title="Ordered">
      <DateRangeField id="story-ordered" onChange={setValue} value={value} />
    </FilterSection>
  );
}

function FacetDemo({
  initial = [],
  options = AUTHOR_OPTIONS,
  status = "success",
}: {
  initial?: string[];
  options?: FacetOption[];
  status?: FacetOptionsStatus;
}) {
  const [value, setValue] = useState(initial);
  const [retries, setRetries] = useState(0);
  return (
    <div className="flex flex-col gap-2">
      <FacetMultiselect
        fallbackLabel={() => FILTER_TEXT.unavailable.author}
        label="Authors"
        onRetry={() => setRetries((count) => count + 1)}
        onValueChange={setValue}
        options={options}
        placeholder="Any author"
        searchPlaceholder="Search authors"
        selectedText={(count) => `${count} selected`}
        status={status}
        value={value}
      />
      <output className="text-xs text-muted-foreground">{`retries: ${retries}`}</output>
    </div>
  );
}

function NumberRangeDemo({ initial }: { initial: RangeValue<number> }) {
  const [value, setValue] = useState(initial);
  return (
    <FilterSection title="Pages">
      <NumberRangeField id="story-pages" min={0} onChange={setValue} unit="pp." value={value} />
    </FilterSection>
  );
}

function PresenceDemo() {
  const [value, setValue] = useState<Nullable<boolean>>(null);
  return (
    <FilterSection title="Cover">
      <PresenceFilterField onChange={setValue} value={value} />
    </FilterSection>
  );
}

function YearRangeDemo() {
  const [value, setValue] = useState<RangeValue<number>>({ from: 2024, to: 2010 });
  return (
    <FilterSection title="Year">
      <YearRangeField
        id="story-year"
        max={2026}
        min={1900}
        onChange={setValue}
        pickerLabels={YEAR_PICKER_LABELS}
        value={value}
      />
    </FilterSection>
  );
}

const meta = {
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  tags: ["ai-generated"],
  title: "Filters/FilterFields",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const NumberRangeEmpty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByText(FILTER_TEXT.rangeError)).toBeNull();
  },
  render: () => <NumberRangeDemo initial={{ from: null, to: null }} />,
};

export const NumberRangeOneSided: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox", { name: FILTER_TEXT.rangeFrom })).toHaveValue("0");
    await expect(canvas.queryByText(FILTER_TEXT.rangeError)).toBeNull();
  },
  render: () => <NumberRangeDemo initial={{ from: 0, to: null }} />,
};

export const NumberRangeInverted: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(FILTER_TEXT.rangeError)).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: FILTER_TEXT.rangeTo })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  },
  render: () => <NumberRangeDemo initial={{ from: 500, to: 100 }} />,
};

export const NumberRangeRawInvalid: Story = {
  play: async ({ canvas }) => {
    const from = canvas.getByRole("textbox", { name: FILTER_TEXT.rangeFrom });
    await userEvent.type(from, "12x");
    await expect(from).toHaveValue("12x");
    await expect(canvas.getByText(FILTER_TEXT.invalidNumber)).toBeVisible();
    await userEvent.clear(from);
    await expect(canvas.queryByText(FILTER_TEXT.invalidNumber)).toBeNull();
  },
  render: () => <NumberRangeDemo initial={{ from: null, to: null }} />,
};

export const DateRangeInverted: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(FILTER_TEXT.rangeError)).toBeVisible();
  },
  render: () => <DateRangeDemo initial={{ from: "2026-03-10", to: "2026-01-05" }} />,
};

export const DateRangeInvalidDate: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(FILTER_TEXT.invalidDate)).toBeVisible();
  },
  render: () => <DateRangeDemo initial={{ from: "2026-02-31", to: null }} />,
};

export const YearRangeInverted: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(FILTER_TEXT.rangeError)).toBeVisible();
  },
  render: () => <YearRangeDemo />,
};

export const Presence: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByText(FILTER_TEXT.presence.yes));
    await expect(canvas.getByText(FILTER_TEXT.presence.yes)).toHaveAttribute("data-state", "on");
  },
  render: () => <PresenceDemo />,
};

export const FacetSelection: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(FILTER_TEXT.unavailable.author)).toBeVisible();
    await expect(
      canvas.getByRole("button", {
        name: FILTER_TEXT.removeOption.replace("{label}", "Neil Gaiman"),
      }),
    ).toBeVisible();
  },
  render: () => <FacetDemo initial={["author-gaiman", "author-removed"]} />,
};

export const FacetLoading: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Authors/ }));
    const popover = within(await within(document.body).findByRole("dialog"));
    await waitFor(() => expect(popover.getByText(messages.common.loading)).toBeVisible());
  },
  render: () => <FacetDemo options={[]} status="pending" />,
};

export const FacetErrorWithRetry: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Authors/ }));
    const popover = within(await within(document.body).findByRole("dialog"));
    await waitFor(() => expect(popover.getByText(FILTER_TEXT.loadError)).toBeVisible());
    await userEvent.click(popover.getByRole("button", { name: FILTER_TEXT.retry }));
    await expect(canvas.getByText("retries: 1")).toBeInTheDocument();
  },
  render: () => <FacetDemo initial={["author-pratchett"]} options={[]} status="error" />,
};

export const FacetEmptyScope: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Authors/ }));
    const popover = within(await within(document.body).findByRole("dialog"));
    await waitFor(() => expect(popover.getByText(FILTER_TEXT.emptyScope)).toBeVisible());
  },
  render: () => <FacetDemo options={[]} />,
};

export const FacetNoMatches: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Authors/ }));
    const popover = within(document.body);
    await userEvent.type(await popover.findByPlaceholderText("Search authors"), "zzz");
    await expect(await popover.findByText(FILTER_TEXT.noResults)).toBeVisible();
  },
  render: () => <FacetDemo />,
};
