import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import { GraphPersonLegend } from "./graph-person-legend";

const legend = messages.relationships.workspace.legend;

const categories = messages.relationships.categories;

function legendItem(label: string): HTMLElement {
  const item = legendItems().find((candidate) => candidate.textContent === label);
  if (item === undefined) throw new Error(`no legend entry labelled ${label}`);
  return item;
}

function legendItems() {
  return within(screen.getByRole("list", { name: legend.title })).getAllByRole("listitem");
}

function swatchLine(label: string): Element {
  const line = legendItem(label).querySelector('line[class*="stroke-relation-"]');
  if (line === null) throw new Error(`no line swatch in the ${label} entry`);
  return line;
}

describe("GraphPersonLegend", () => {
  it("renders nothing while no lines are drawn", () => {
    renderWithProviders(<GraphPersonLegend tones={[]} />);

    expect(screen.queryByText(legend.title)).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists only the drawn line kinds, in the given order, under its title", () => {
    renderWithProviders(<GraphPersonLegend tones={["family", "conflict"]} />);

    expect(legendItems().map((item) => item.textContent)).toEqual([
      categories.family,
      categories.conflict,
    ]);
  });

  it("names mixed and hidden pairs", () => {
    renderWithProviders(<GraphPersonLegend tones={["mixed", "masked"]} />);

    expect(legendItems().map((item) => item.textContent)).toEqual([legend.mixed, legend.masked]);
  });

  it("draws the family swatch as a solid line in the family colour", () => {
    renderWithProviders(<GraphPersonLegend tones={["family", "conflict", "masked"]} />);

    const line = swatchLine(categories.family);

    expect(line).toHaveClass("stroke-relation-family");
    expect(line).not.toHaveAttribute("stroke-dasharray");
  });

  it("draws the conflict swatch dashed in the conflict colour", () => {
    renderWithProviders(<GraphPersonLegend tones={["family", "conflict", "masked"]} />);

    const line = swatchLine(categories.conflict);

    expect(line).toHaveClass("stroke-relation-conflict");
    expect(line).toHaveAttribute("stroke-dasharray", "7 5");
  });

  it("draws the hidden pairs swatch dotted in the neutral colour", () => {
    renderWithProviders(<GraphPersonLegend tones={["family", "conflict", "masked"]} />);

    const line = swatchLine(legend.masked);

    expect(line).toHaveClass("stroke-relation-neutral");
    expect(line).toHaveAttribute("stroke-dasharray", "3 6");
  });

  it("draws the mixed types swatch in the neutral colour", () => {
    renderWithProviders(<GraphPersonLegend tones={["mixed", "masked"]} />);

    expect(swatchLine(legend.mixed)).toHaveClass("stroke-relation-neutral");
  });

  it("offers no toggle or other control", () => {
    renderWithProviders(
      <GraphPersonLegend tones={["family", "romantic", "conflict", "custom", "mixed", "masked"]} />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("strikes through none of its entries", () => {
    renderWithProviders(
      <GraphPersonLegend tones={["family", "romantic", "conflict", "custom", "mixed", "masked"]} />,
    );

    const struck = legendItems().filter((item) => item.querySelector(".line-through") !== null);

    expect(struck).toEqual([]);
  });
});
