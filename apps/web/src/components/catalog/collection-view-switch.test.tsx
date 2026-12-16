import { describe, expect, it, vi } from "vitest";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { CollectionToolbar } from "./collection-toolbar";
import { CollectionViewSwitch } from "./collection-view-switch";
import { ResponsiveSortControl } from "./responsive-sort-control";

const VIEW_COPY = messages.common.collection.view;

describe("CollectionViewSwitch", () => {
  it("names the switch and both views and checks only the current one", () => {
    renderWithProviders(<CollectionViewSwitch onChange={vi.fn()} value="list" />);

    expect(screen.getByRole("radiogroup", { name: VIEW_COPY.label })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: VIEW_COPY.grid })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: VIEW_COPY.list })).toBeChecked();
  });

  it("reports the clicked view as its domain value", async () => {
    const onChange = vi.fn();
    renderWithProviders(<CollectionViewSwitch onChange={onChange} value="list" />);

    await userEvent.click(screen.getByRole("radio", { name: VIEW_COPY.grid }));

    expect(onChange.mock.calls).toEqual([["grid"]]);
  });

  it("stays on the given view until its value changes", async () => {
    renderWithProviders(<CollectionViewSwitch onChange={vi.fn()} value="list" />);

    await userEvent.click(screen.getByRole("radio", { name: VIEW_COPY.grid }));

    expect(screen.getByRole("radio", { name: VIEW_COPY.list })).toBeChecked();
  });

  it("takes the keyboard focus to the active view", async () => {
    renderWithProviders(<CollectionViewSwitch onChange={vi.fn()} value="list" />);

    await userEvent.tab();

    expect(screen.getByRole("radio", { name: VIEW_COPY.list })).toHaveFocus();
  });

  it("leaves the search and the sort untouched when the view changes", async () => {
    const onSearch = vi.fn();
    const onSort = vi.fn();
    const onView = vi.fn();
    renderWithProviders(
      <CollectionToolbar
        search={
          <DebouncedSearchInput
            label="Пошук книг"
            onClear={vi.fn()}
            onSearch={onSearch}
            placeholder="Пошук"
            value="дюна"
          />
        }
        sort={
          <ResponsiveSortControl
            defaultValue="created_desc"
            onChange={onSort}
            options={[
              { label: "Спершу нові", value: "created_desc" },
              { label: "Назва від А до Я", value: "title_asc" },
            ]}
            value="title_asc"
          />
        }
        variant="full"
        view={<CollectionViewSwitch onChange={onView} value="grid" />}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: VIEW_COPY.list }));

    expect(onView.mock.calls).toEqual([["list"]]);
    expect(onSearch).not.toHaveBeenCalled();
    expect(onSort).not.toHaveBeenCalled();
  });
});
