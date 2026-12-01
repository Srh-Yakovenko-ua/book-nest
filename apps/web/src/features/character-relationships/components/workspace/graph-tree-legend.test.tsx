import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import { GraphTreeLegend } from "./graph-tree-legend";

const treeLegend = messages.relationships.workspace.tree.legend;

function legendLabels() {
  return within(screen.getByRole("list", { name: treeLegend.title }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("GraphTreeLegend", () => {
  it("renders nothing while no line is drawn and no side relative is shown", () => {
    renderWithProviders(<GraphTreeLegend keys={[]} showSide={false} />);

    expect(screen.queryByText(treeLegend.title)).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("shows its title while a line is drawn", () => {
    renderWithProviders(<GraphTreeLegend keys={["biological"]} showSide={false} />);

    expect(screen.getByText(treeLegend.title)).toBeVisible();
  });

  it("lists only the drawn line kinds, one entry each, in the given order", () => {
    renderWithProviders(
      <GraphTreeLegend keys={["adoptive", "siblings", "distant", "conflict"]} showSide={false} />,
    );

    expect(legendLabels()).toEqual([
      treeLegend.items.adoptive,
      treeLegend.items.siblings,
      treeLegend.items.distant,
      treeLegend.items.conflict,
    ]);
  });

  it("ends the list with the side relative frame when one is shown", () => {
    renderWithProviders(<GraphTreeLegend keys={["biological", "marriages"]} showSide />);

    expect(legendLabels()).toEqual([
      treeLegend.items.biological,
      treeLegend.items.marriages,
      treeLegend.side,
    ]);
  });

  it("lists only the side relative frame while no line is drawn", () => {
    renderWithProviders(<GraphTreeLegend keys={[]} showSide />);

    expect(legendLabels()).toEqual([treeLegend.side]);
  });

  it("offers no control to expand or collapse the full legend", () => {
    renderWithProviders(
      <GraphTreeLegend
        keys={[
          "biological",
          "adoptive",
          "step",
          "marriages",
          "exUnions",
          "siblings",
          "guardians",
          "distant",
          "conflict",
        ]}
        showSide
      />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
