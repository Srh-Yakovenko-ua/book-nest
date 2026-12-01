import type { ComponentProps } from "react";

import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphNetworkLegend } from "./graph-network-legend";

const copy = messages.relationships.workspace.network.legend;

const STRONG_WORDING = /сильн|strong/i;

const SCENES = {
  focus: { hasNeighbors: true, kind: "focus" },
  focusAlone: { hasNeighbors: false, kind: "focus" },
  overview: { hasLinks: true, kind: "overview" },
  overviewUnlinked: { hasLinks: false, kind: "overview" },
} as const satisfies Record<string, ComponentProps<typeof GraphNetworkLegend>["scene"]>;

function entries(): string[] {
  return within(screen.getByRole("list", { name: copy.title }))
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

function renderLegend({
  hasSelection = false,
  scene,
}: {
  hasSelection?: boolean;
  scene: ComponentProps<typeof GraphNetworkLegend>["scene"];
}) {
  renderWithProviders(<GraphNetworkLegend hasSelection={hasSelection} scene={scene} />);
}

describe("GraphNetworkLegend", () => {
  it("explains groups, the links between them and the line width on the overview", () => {
    renderLegend({ scene: SCENES.overview });

    expect(entries()).toEqual(expect.arrayContaining([copy.group, copy.aggregate, copy.thickness]));
  });

  it("explains characters, their links and links to other groups on a group map", () => {
    renderLegend({ scene: SCENES.focus });

    expect(entries()).toEqual(expect.arrayContaining([copy.character, copy.pair, copy.memberLink]));
    expect(entries()).not.toContain(copy.aggregate);
  });

  it("leaves the links to other groups out of a group map without neighbor groups", () => {
    renderLegend({ scene: SCENES.focusAlone });

    expect(entries()).not.toContain(copy.memberLink);
    expect(entries()).not.toContain(copy.neighbor);
  });

  it("says there are no links between groups instead of explaining line width", () => {
    renderLegend({ scene: SCENES.overviewUnlinked });

    expect(entries()).toContain(copy.noGroupLinks);
    expect(entries()).not.toContain(copy.thickness);
    expect(entries()).not.toContain(copy.count);
  });

  it.each([
    ["overview", SCENES.overview],
    ["group map", SCENES.focus],
  ] as const)("never calls a thick line a strong link on the %s", (_, scene) => {
    renderLegend({ hasSelection: true, scene });

    expect(entries().filter((entry) => STRONG_WORDING.test(entry))).toEqual([]);
  });

  it.each([
    ["overview", SCENES.overview],
    ["group map", SCENES.focus],
  ] as const)("shows no selected or dimmed marks on the %s without a selection", (_, scene) => {
    renderLegend({ scene });

    expect(entries()).not.toContain(copy.selected);
    expect(entries()).not.toContain(copy.dimmed);
  });

  it("explains the selected and dimmed marks once something is selected", () => {
    renderLegend({ hasSelection: true, scene: SCENES.overview });

    expect(entries()).toEqual(expect.arrayContaining([copy.selected, copy.dimmed]));
  });

  it("expands the collapsed legend on narrow layouts", async () => {
    renderLegend({ scene: SCENES.overview });
    const toggle = screen.getByRole("button", { name: copy.title });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute(
      "aria-controls",
      screen.getByRole("list", { name: copy.title }).id,
    );
  });
});
