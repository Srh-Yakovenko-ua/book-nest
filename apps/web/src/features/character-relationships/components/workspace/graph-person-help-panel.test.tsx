import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphPersonHelpPanel } from "./graph-person-help-panel";

const help = messages.relationships.workspace.help;

const STEPS = [
  help.panel.steps.character,
  help.panel.steps.depth,
  help.panel.steps.details,
  help.panel.steps.path,
];

function helpRegion(): HTMLElement {
  return screen.getByRole("complementary", { name: help.title });
}

function renderHelp(overrides: Partial<ComponentProps<typeof GraphPersonHelpPanel>> = {}) {
  renderWithProviders(
    <GraphPersonHelpPanel
      id="graph-person-help"
      onClose={vi.fn()}
      onRestoreFocus={vi.fn()}
      open
      personMode="map"
      widthClass="wide"
      {...overrides}
    />,
  );
}

describe("GraphPersonHelpPanel beside the map", () => {
  it.each(["medium", "wide"] as const)(
    "shows a region named after the map help at %s width",
    (widthClass) => {
      renderHelp({ widthClass });

      expect(helpRegion()).toBeInTheDocument();
    },
  );

  it("titles the panel with a level 2 heading", () => {
    renderHelp();

    expect(
      within(helpRegion()).getByRole("heading", { level: 2, name: help.title }),
    ).toBeInTheDocument();
  });

  it("lists the four steps in order, each a level 3 title with its text", () => {
    renderHelp();

    const steps = within(within(helpRegion()).getByRole("list"))
      .getAllByRole("listitem")
      .map((item) => ({
        text: within(item).getByRole("paragraph").textContent,
        title: within(item).getByRole("heading", { level: 3 }).textContent,
      }));

    expect(steps).toEqual(STEPS);
  });

  it("shows the reading context note outside the steps list", () => {
    renderHelp();

    expect(within(helpRegion()).getByText(help.panel.note)).toBeInTheDocument();
    expect(
      within(within(helpRegion()).getByRole("list")).queryByText(help.panel.note),
    ).not.toBeInTheDocument();
  });

  it("hides every icon from assistive technology", () => {
    renderHelp();

    const icons = Array.from(helpRegion().querySelectorAll("svg"));

    expect(icons.length).toBeGreaterThanOrEqual(STEPS.length + 1);
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("closes from its close button and hands the focus back", async () => {
    const onClose = vi.fn();
    const onRestoreFocus = vi.fn();
    renderHelp({ onClose, onRestoreFocus });

    await userEvent.click(screen.getByRole("button", { name: help.panel.close }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onRestoreFocus).toHaveBeenCalledOnce();
  });

  it("leaves the region out while the help is closed", () => {
    renderHelp({ open: false });

    expect(screen.queryByRole("complementary", { name: help.title })).not.toBeInTheDocument();
  });
});

describe("GraphPersonHelpPanel on a compact screen", () => {
  it("opens as a dialog named after the map help", () => {
    renderHelp({ widthClass: "compact" });

    expect(screen.getByRole("dialog", { name: help.title })).toBeInTheDocument();
  });

  it("describes the dialog with what the help covers", () => {
    renderHelp({ widthClass: "compact" });

    expect(screen.getByRole("dialog", { name: help.title })).toHaveAccessibleDescription(
      help.panel.description,
    );
  });

  it("asks to close from its close button", async () => {
    const onClose = vi.fn();
    renderHelp({ onClose, widthClass: "compact" });

    await userEvent.click(screen.getByRole("button", { name: help.panel.close }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
