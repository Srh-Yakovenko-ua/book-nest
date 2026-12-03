import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphPersonLines } from "../../model/workspace/graph-workspace-params";

import { GraphPersonLinesMenu } from "./graph-person-lines-menu";

const copy = messages.relationships.workspace.personLines;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.personLines",
});

const TRIGGER_NAMES = {
  all: translate("trigger", { lines: copy.all }),
  primary: translate("trigger", { lines: copy.primary }),
} as const;

async function openMenu(lines: GraphPersonLines) {
  await userEvent.click(screen.getByRole("button", { name: TRIGGER_NAMES[lines] }));
  return screen.findByRole("menu");
}

function showMenu(lines: GraphPersonLines) {
  const setPersonLines = vi.fn();
  renderWithProviders(<GraphPersonLinesMenu actions={{ setPersonLines }} params={{ lines }} />);
  return setPersonLines;
}

describe("GraphPersonLinesMenu", () => {
  it("names its trigger after the main lines while the map shows them", () => {
    showMenu("primary");

    expect(screen.getByRole("button", { name: TRIGGER_NAMES.primary })).toBeInTheDocument();
  });

  it("names its trigger after all lines while the map shows every link", () => {
    showMenu("all");

    expect(screen.getByRole("button", { name: TRIGGER_NAMES.all })).toBeInTheDocument();
  });

  it("offers the main lines and all lines in that order", async () => {
    showMenu("primary");

    const menu = await openMenu("primary");

    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => item.textContent),
    ).toEqual([copy.primary, copy.all]);
  });

  it("explains under its label that only the number of shown lines changes", async () => {
    showMenu("primary");

    const menu = await openMenu("primary");

    expect(within(menu).getByText(copy.hint)).toBeVisible();
  });

  it("checks the main lines while the map shows them", async () => {
    showMenu("primary");

    const menu = await openMenu("primary");

    expect(within(menu).getByRole("menuitemradio", { name: copy.primary })).toBeChecked();
    expect(within(menu).getByRole("menuitemradio", { name: copy.all })).not.toBeChecked();
  });

  it("checks all lines while the map shows every link", async () => {
    showMenu("all");

    const menu = await openMenu("all");

    expect(within(menu).getByRole("menuitemradio", { name: copy.all })).toBeChecked();
    expect(within(menu).getByRole("menuitemradio", { name: copy.primary })).not.toBeChecked();
  });

  it("asks for all lines when all lines are chosen", async () => {
    const setPersonLines = showMenu("primary");

    const menu = await openMenu("primary");
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: copy.all }));

    expect(setPersonLines).toHaveBeenCalledExactlyOnceWith("all");
  });

  it("asks for the main lines when they are chosen back", async () => {
    const setPersonLines = showMenu("all");

    const menu = await openMenu("all");
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: copy.primary }));

    expect(setPersonLines).toHaveBeenCalledExactlyOnceWith("primary");
  });

  it("closes on Escape and gives the focus back to its trigger", async () => {
    const setPersonLines = showMenu("primary");

    await openMenu("primary");
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: TRIGGER_NAMES.primary })).toHaveFocus(),
    );
    expect(setPersonLines).not.toHaveBeenCalled();
  });
});
