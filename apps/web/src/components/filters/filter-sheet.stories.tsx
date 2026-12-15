import type { Nullable } from "@app/shared";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { ChipGroup } from "@/components/ui/chip-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import { FilterSection } from "./filter-section";
import { FilterSheet } from "./filter-sheet";

type DemoFilters = {
  genres: string[];
  statuses: string[];
  yearFrom: Nullable<number>;
  yearTo: Nullable<number>;
};

type DemoSheetProps = {
  extraSections?: number;
  initial?: Partial<DemoFilters>;
};

const STORY = {
  active: demoFilters({ genres: ["fantasy", "thriller"], statuses: ["reading"], yearFrom: 2000 }),
  description: "Звузь добірку книг у бібліотеці.",
  dimensions: [
    filterFieldsDimension<DemoFilters>({ id: "statuses", keys: ["statuses"] }),
    filterFieldsDimension<DemoFilters>({ id: "genres", keys: ["genres"] }),
    filterFieldsDimension<DemoFilters>({ id: "year", keys: ["yearFrom", "yearTo"] }),
  ],
  extraSectionTitles: ["Обкладинка", "Мова", "Видавництво", "Серія", "Тег", "Магазин"],
  genres: [
    { label: "Фентезі", value: "fantasy" },
    { label: "Трилер", value: "thriller" },
    { label: "Романтика", value: "romance" },
    { label: "Нон-фікшн", value: "nonfiction" },
  ],
  labels: {
    apply: "Застосувати",
    done: "Готово",
    live: "Зміни застосовуються одразу",
    rangeError: "Мінімальне значення не може перевищувати максимальне",
    rangeFrom: "Від",
    reset: "Скинути",
    trigger: "Фільтри",
    triggerPrefix: /^Фільтри/,
    triggerWithCount: "Фільтри, 3 активні",
  },
  presence: [
    { label: "Усі", value: "any" },
    { label: "Є", value: "yes" },
    { label: "Немає", value: "no" },
  ],
  statuses: [
    { label: "Хочу прочитати", value: "want_to_read" },
    { label: "Читаю", value: "reading" },
    { label: "Прочитано", value: "finished" },
  ],
  viewports: {
    phone390: {
      name: "Phone 390",
      styles: { height: "844px", width: "390px" },
      type: "mobile",
    },
  },
} as const;

function DeferredFilterSheetDemo({ extraSections = 0, initial }: DemoSheetProps) {
  const [committed, setCommitted] = useState(() => demoFilters(initial));
  const defaults = demoFilters();
  const filters = useFilterDraft({
    committed,
    defaults,
    isEqual: areFilterValuesEqual,
    onApply: setCommitted,
    validate: isYearRangeValid,
  });

  return (
    <FilterSheet
      activeCount={countActiveDimensions(committed, defaults, STORY.dimensions)}
      canApply={filters.canApply}
      canReset={filters.canReset}
      description={STORY.description}
      onApply={filters.applyDraft}
      onOpenChange={filters.changeOpen}
      onReset={filters.resetDraft}
      open={filters.open}
    >
      <DemoFields filters={filters.draft} onChange={filters.patchDraft} />
      {STORY.extraSectionTitles.slice(0, extraSections).map((title) => (
        <PresenceSection key={title} title={title} />
      ))}
    </FilterSheet>
  );
}

function DemoFields({
  filters,
  onChange,
}: {
  filters: DemoFilters;
  onChange: (patch: Partial<DemoFilters>) => void;
}) {
  const t = useTranslations("common.filters");
  const rangeErrorId = useId();
  const errorId = isYearRangeValid(filters) ? null : rangeErrorId;

  return (
    <>
      <FilterSection title="Статус читання">
        <ChipGroup
          label="Статус читання"
          mode="multi"
          onValueChange={(statuses) => onChange({ statuses })}
          options={STORY.statuses}
          value={filters.statuses}
        />
      </FilterSection>
      <FilterSection description="Можна обрати кілька жанрів." title="Жанр">
        <ChipGroup
          label="Жанр"
          mode="multi"
          onValueChange={(genres) => onChange({ genres })}
          options={STORY.genres}
          value={filters.genres}
        />
      </FilterSection>
      <FilterSection title="Рік видання">
        <div className="grid grid-cols-2 gap-3">
          <YearInput
            errorId={errorId}
            label={t("rangeFrom")}
            onChange={(yearFrom) => onChange({ yearFrom })}
            value={filters.yearFrom}
          />
          <YearInput
            errorId={errorId}
            label={t("rangeTo")}
            onChange={(yearTo) => onChange({ yearTo })}
            value={filters.yearTo}
          />
        </div>
        {errorId === null ? null : (
          <p className="text-xs text-error" id={errorId}>
            {t("rangeError")}
          </p>
        )}
      </FilterSection>
    </>
  );
}

function demoFilters(overrides: Partial<DemoFilters> = {}): DemoFilters {
  return { genres: [], statuses: [], yearFrom: null, yearTo: null, ...overrides };
}

function isYearRangeValid({ yearFrom, yearTo }: DemoFilters): boolean {
  return yearFrom === null || yearTo === null || yearFrom <= yearTo;
}

function LiveFilterSheetDemo() {
  const [committed, setCommitted] = useState(() => demoFilters({ genres: ["fantasy"] }));
  const [open, setOpen] = useState(false);
  const defaults = demoFilters();

  return (
    <FilterSheet
      activeCount={countActiveDimensions(committed, defaults, STORY.dimensions)}
      canReset={!areFilterValuesEqual(committed, defaults)}
      description={STORY.description}
      mode="live"
      onOpenChange={setOpen}
      onReset={() => setCommitted(defaults)}
      open={open}
    >
      <DemoFields
        filters={committed}
        onChange={(patch) => setCommitted((current) => ({ ...current, ...patch }))}
      />
    </FilterSheet>
  );
}

async function openFilterSheet(canvasElement: HTMLElement) {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: STORY.labels.triggerPrefix }),
  );
  const dialog = await within(document.body).findByRole("dialog");
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

function PresenceSection({ title }: { title: string }) {
  const [value, setValue] = useState("any");
  return (
    <FilterSection title={title}>
      <ChipGroup
        label={title}
        mode="single"
        onValueChange={setValue}
        options={STORY.presence}
        value={value}
      />
    </FilterSection>
  );
}

function toYear(value: string): Nullable<number> {
  const year = Number(value);
  return value.trim() === "" || Number.isNaN(year) ? null : year;
}

function YearInput({
  errorId,
  label,
  onChange,
  value,
}: {
  errorId: Nullable<string>;
  label: string;
  onChange: (year: Nullable<number>) => void;
  value: Nullable<number>;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        aria-describedby={errorId ?? undefined}
        aria-invalid={errorId !== null}
        id={id}
        inputMode="numeric"
        onChange={(event) => onChange(toYear(event.target.value))}
        type="number"
        value={value ?? ""}
      />
    </div>
  );
}

const meta = {
  component: DeferredFilterSheetDemo,
  parameters: {
    viewport: { options: STORY.viewports },
  },
  tags: ["ai-generated"],
  title: "Filters/FilterSheet",
} satisfies Meta<typeof DeferredFilterSheetDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: STORY.labels.trigger });
    await expect(trigger).not.toHaveAttribute("aria-label");

    const sheet = await openFilterSheet(canvasElement);
    await expect(sheet.getByRole("button", { name: STORY.labels.reset })).toBeDisabled();
    await expect(sheet.getByRole("button", { name: STORY.labels.apply })).toBeEnabled();
  },
};

export const Active: Story = {
  args: { initial: STORY.active },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: STORY.labels.triggerWithCount }),
    ).toBeVisible();

    const sheet = await openFilterSheet(canvasElement);
    await expect(sheet.getByRole("button", { name: STORY.labels.reset })).toBeEnabled();
  },
};

export const LongBody: Story = {
  args: { extraSections: STORY.extraSectionTitles.length, initial: STORY.active },
  play: async ({ canvasElement }) => {
    const sheet = await openFilterSheet(canvasElement);
    await expect(sheet.getByRole("button", { name: STORY.labels.apply })).toBeVisible();
  },
};

export const Invalid: Story = {
  args: { initial: { yearFrom: 2010, yearTo: 2020 } },
  play: async ({ canvasElement }) => {
    const sheet = await openFilterSheet(canvasElement);
    const yearFrom = sheet.getByLabelText(STORY.labels.rangeFrom);
    await userEvent.clear(yearFrom);
    await userEvent.type(yearFrom, "2030");

    await expect(sheet.getByText(STORY.labels.rangeError)).toBeVisible();
    await expect(sheet.getByRole("button", { name: STORY.labels.apply })).toBeDisabled();
  },
};

export const Live: Story = {
  play: async ({ canvasElement }) => {
    const sheet = await openFilterSheet(canvasElement);
    await expect(sheet.getByText(STORY.labels.live)).toBeVisible();

    await userEvent.click(sheet.getByRole("button", { name: STORY.labels.done }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
  },
  render: () => <LiveFilterSheetDemo />,
};

export const EscapeReturnsFocus: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: STORY.labels.trigger });

    await openFilterSheet(canvasElement);
    await waitFor(() => expect(trigger).not.toHaveFocus());
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const Mobile: Story = {
  args: { extraSections: 3, initial: STORY.active },
  globals: { viewport: { isRotated: false, value: "phone390" } },
  play: async ({ canvasElement }) => {
    const sheet = await openFilterSheet(canvasElement);
    await expect(sheet.getByRole("button", { name: STORY.labels.apply })).toBeVisible();
  },
};
