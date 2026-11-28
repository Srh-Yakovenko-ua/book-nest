import type { ComponentProps } from "react";

import { RelationshipCategorySchema } from "@app/shared";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphWorkspaceFilters } from "./graph-workspace-filters";

const copy = messages.relationships.workspace.filters;

const categoryNames = messages.relationships.categories;

const typeNames = messages.relationships.types;

const typeControls = messages.relationships.graph.controls.types;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.filters",
});

async function openFilters(activeCount: number): Promise<HTMLElement> {
  const trigger =
    activeCount === 0 ? copy.trigger : translate("triggerCount", { count: activeCount });
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  return screen.findByRole("group", { name: copy.categories });
}

async function openTypes(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: copy.types }));
  await screen.findByPlaceholderText(typeControls.search);
}

function renderFilters(overrides: Partial<ComponentProps<typeof GraphWorkspaceFilters>> = {}) {
  renderWithProviders(
    <GraphWorkspaceFilters
      categories={[]}
      onChange={vi.fn()}
      onReset={vi.fn()}
      triggerId="graph-workspace-filters"
      types={[]}
      {...overrides}
    />,
  );
}

describe("GraphWorkspaceFilters", () => {
  it("lists every category as one checkbox group in the schema order", async () => {
    renderFilters();

    const group = await openFilters(0);

    const boxes = within(group).getAllByRole("checkbox");
    expect(boxes).toHaveLength(RelationshipCategorySchema.options.length);
    RelationshipCategorySchema.options.forEach((category, index) => {
      expect(boxes[index]).toHaveAccessibleName(categoryNames[category]);
    });
  });

  it("checks only the categories already chosen", async () => {
    renderFilters({ categories: ["social"] });

    const group = await openFilters(1);

    expect(within(group).getByRole("checkbox", { name: categoryNames.social })).toBeChecked();
    expect(within(group).getByRole("checkbox", { name: categoryNames.family })).not.toBeChecked();
  });

  it("adds a checked category in the schema order and keeps the chosen types", async () => {
    const onChange = vi.fn();
    renderFilters({ categories: ["social"], onChange, types: ["friend_of"] });
    const group = await openFilters(2);

    await userEvent.click(within(group).getByRole("checkbox", { name: categoryNames.family }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family", "social"],
      types: ["friend_of"],
    });
  });

  it("drops an unchecked category and keeps the others in the schema order", async () => {
    const onChange = vi.fn();
    renderFilters({ categories: ["family", "social", "conflict"], onChange });
    const group = await openFilters(3);

    await userEvent.click(within(group).getByRole("checkbox", { name: categoryNames.social }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family", "conflict"],
      types: [],
    });
  });

  it("narrows the type options to the search text", async () => {
    renderFilters();
    await openFilters(0);
    await openTypes();

    await userEvent.type(screen.getByPlaceholderText(typeControls.search), typeNames.sibling_of);

    expect(await screen.findByRole("option", { name: typeNames.sibling_of })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: typeNames.friend_of })).not.toBeInTheDocument();
  });

  it("adds a searched type in the schema order and keeps the chosen categories", async () => {
    const onChange = vi.fn();
    renderFilters({ categories: ["family"], onChange, types: ["spouse_of"] });
    await openFilters(2);
    await openTypes();

    await userEvent.type(screen.getByPlaceholderText(typeControls.search), typeNames.sibling_of);
    await userEvent.click(await screen.findByRole("option", { name: typeNames.sibling_of }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family"],
      types: ["sibling_of", "spouse_of"],
    });
  });

  it("offers only the types of the chosen categories", async () => {
    renderFilters({ categories: ["social"] });
    await openFilters(1);

    await openTypes();

    expect(screen.getByRole("option", { name: typeNames.friend_of })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: typeNames.enemy_of })).not.toBeInTheDocument();
  });

  it("resets the filters from the reset button", async () => {
    const onReset = vi.fn();
    renderFilters({ categories: ["social"], onReset });
    await openFilters(1);

    await userEvent.click(screen.getByRole("button", { name: copy.reset }));

    expect(onReset).toHaveBeenCalledOnce();
  });

  it("disables the reset button while no filter is active", async () => {
    renderFilters();

    await openFilters(0);

    expect(screen.getByRole("button", { name: copy.reset })).toBeDisabled();
  });
});
