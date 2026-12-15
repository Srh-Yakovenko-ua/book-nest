import "@testing-library/jest-dom/vitest";

import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { useListsQuery } from "../model/use-lists-query";
import { ListsAdvancedFilters } from "./lists-advanced-filters";

const FILTERS = messages.common.filters;

const LIST_FILTERS = messages.lists.catalog.filters;

const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

function chipOf(dialog: HTMLElement, { group, label }: { group: string; label: string }) {
  const section = within(dialog).getByRole("group", { name: group });
  return within(within(section).getByRole("toolbar")).getByRole("button", { name: label });
}

function ListsFiltersHarness() {
  const { setState, state } = useListsQuery();
  return <ListsAdvancedFilters setState={setState} state={state} />;
}

async function openFilters(trigger: string): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  return screen.findByRole("dialog", { name: FILTERS.title });
}

function showFilters(search = "") {
  const events: UrlUpdateEvent[] = [];
  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={(event) => events.push(event)} searchParams={search}>
      <ListsFiltersHarness />
    </NuqsTestingAdapter>,
  );
  return { events };
}

describe("ListsAdvancedFilters", () => {
  it("counts every filled group once on the trigger, whatever its number of values", () => {
    showFilters("?fill=with_books,empty&size=small,medium");

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("offers the fill, description and size groups as chips", async () => {
    showFilters();

    const dialog = await openFilters(FILTERS.trigger);

    expect(
      chipOf(dialog, { group: LIST_FILTERS.sections.fill, label: LIST_FILTERS.fillOptions.empty }),
    ).toBeInTheDocument();
    expect(
      chipOf(dialog, {
        group: LIST_FILTERS.sections.description,
        label: LIST_FILTERS.descriptionOptions.without_description,
      }),
    ).toBeInTheDocument();
    expect(
      chipOf(dialog, { group: LIST_FILTERS.sections.size, label: LIST_FILTERS.sizeOptions.huge }),
    ).toBeInTheDocument();
  });

  it("names the fill chips once, through their section", async () => {
    showFilters();

    const dialog = await openFilters(FILTERS.trigger);
    const section = within(dialog).getByRole("group", { name: LIST_FILTERS.sections.fill });

    expect(within(section).getAllByRole("toolbar")).toHaveLength(1);
    expect(within(section).getByRole("toolbar")).not.toHaveAccessibleName();
    expect(
      within(dialog).queryByRole("toolbar", { name: LIST_FILTERS.sections.fill }),
    ).not.toBeInTheDocument();
  });

  it("commits the whole draft in one URL update on Apply", async () => {
    const { events } = showFilters();
    const dialog = await openFilters(FILTERS.trigger);

    await userEvent.click(
      chipOf(dialog, {
        group: LIST_FILTERS.sections.fill,
        label: LIST_FILTERS.fillOptions.with_books,
      }),
    );
    await userEvent.click(
      chipOf(dialog, {
        group: LIST_FILTERS.sections.description,
        label: LIST_FILTERS.descriptionOptions.without_description,
      }),
    );
    await userEvent.click(
      chipOf(dialog, { group: LIST_FILTERS.sections.size, label: LIST_FILTERS.sizeOptions.small }),
    );
    expect(events).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(events).toHaveLength(1));
    const url = events[0]?.searchParams;
    expect(url?.get("fill")).toBe("with_books");
    expect(url?.get("description")).toBe("without_description");
    expect(url?.get("size")).toBe("small");
    expect(screen.queryByRole("dialog", { name: FILTERS.title })).not.toBeInTheDocument();
  });

  it("keeps Reset disabled while the draft has no filter", async () => {
    showFilters();

    const dialog = await openFilters(FILTERS.trigger);

    expect(within(dialog).getByRole("button", { name: FILTERS.reset })).toBeDisabled();
  });

  it("resets only the draft, leaving the URL alone until Apply", async () => {
    const { events } = showFilters("?fill=with_books&size=small&sort=title_asc");
    const dialog = await openFilters(translateFilters("triggerCount", { count: 2 }));
    const withBooks = chipOf(dialog, {
      group: LIST_FILTERS.sections.fill,
      label: LIST_FILTERS.fillOptions.with_books,
    });
    expect(withBooks).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.reset }));

    expect(withBooks).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("dialog", { name: FILTERS.title })).toBeInTheDocument();
    expect(events).toEqual([]);

    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() => expect(events).toHaveLength(1));
    const url = events[0]?.searchParams;
    expect(url?.get("fill")).toBeNull();
    expect(url?.get("size")).toBeNull();
    expect(url?.get("sort")).toBe("title_asc");
  });

  it("writes nothing when an unchanged draft is applied", async () => {
    const { events } = showFilters("?fill=with_books");
    const dialog = await openFilters(translateFilters("triggerCount", { count: 1 }));

    await userEvent.click(within(dialog).getByRole("button", { name: FILTERS.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: FILTERS.title })).not.toBeInTheDocument(),
    );
    expect(events).toEqual([]);
  });
});
