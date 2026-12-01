import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import { GraphNetworkHelp } from "./graph-network-help";

const steps = messages.relationships.workspace.networkControls.help.steps;

const SPEC_ORDER = [
  steps.explore,
  steps.groups,
  steps.search,
  steps.links,
  steps.view,
  steps.filters,
  steps.path,
  steps.zoom,
  steps.spoilers,
];

function listedSteps() {
  return within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((item) => ({
      text: within(item).getByRole("paragraph").textContent,
      title: within(item).getByRole("heading", { level: 3 }).textContent,
    }));
}

describe("GraphNetworkHelp", () => {
  it("lists the nine map steps in order, each a level 3 title with its text", () => {
    renderWithProviders(<GraphNetworkHelp />);

    expect(listedSteps()).toEqual(SPEC_ORDER);
  });
});
