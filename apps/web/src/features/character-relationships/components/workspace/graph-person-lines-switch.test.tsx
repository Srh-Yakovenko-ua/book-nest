import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphPersonLines } from "../../model/workspace/graph-workspace-params";

import { GraphPersonLinesSwitch } from "./graph-person-lines-switch";

const copy = messages.relationships.workspace.personLines;

function showSwitch(lines: GraphPersonLines) {
  const setPersonLines = vi.fn();
  renderWithProviders(<GraphPersonLinesSwitch actions={{ setPersonLines }} params={{ lines }} />);
  return setPersonLines;
}

describe("GraphPersonLinesSwitch", () => {
  it("offers the main lines and all lines under the map lines label", () => {
    showSwitch("primary");

    const group = screen.getByRole("radiogroup", { name: copy.label });
    expect(within(group).getAllByRole("radio")).toEqual([
      within(group).getByRole("radio", { name: copy.primary }),
      within(group).getByRole("radio", { name: copy.all }),
    ]);
  });

  it("checks the main lines while the map shows them", () => {
    showSwitch("primary");

    expect(screen.getByRole("radio", { name: copy.primary })).toBeChecked();
    expect(screen.getByRole("radio", { name: copy.all })).not.toBeChecked();
  });

  it("checks all lines while the map shows every link", () => {
    showSwitch("all");

    expect(screen.getByRole("radio", { name: copy.all })).toBeChecked();
    expect(screen.getByRole("radio", { name: copy.primary })).not.toBeChecked();
  });

  it("asks for all lines when all lines are chosen", async () => {
    const setPersonLines = showSwitch("primary");

    await userEvent.click(screen.getByRole("radio", { name: copy.all }));

    expect(setPersonLines).toHaveBeenCalledExactlyOnceWith("all");
  });

  it("asks for the main lines when they are chosen back", async () => {
    const setPersonLines = showSwitch("all");

    await userEvent.click(screen.getByRole("radio", { name: copy.primary }));

    expect(setPersonLines).toHaveBeenCalledExactlyOnceWith("primary");
  });

  it("asks for nothing when the checked option is clicked again", async () => {
    const setPersonLines = showSwitch("primary");

    await userEvent.click(screen.getByRole("radio", { name: copy.primary }));

    expect(setPersonLines).not.toHaveBeenCalled();
  });
});
