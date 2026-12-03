import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphHelpPanel } from "./graph-help-panel";

const help = messages.relationships.workspace.help;

const categories = messages.relationships.categories;

const lineLegend = messages.relationships.workspace.legend;

const treeLegend = messages.relationships.workspace.tree.legend;

const LINE_KEY_LABELS = [
  categories.family,
  categories.romantic,
  categories.social,
  categories.conflict,
  categories.mentorship,
  categories.hierarchy,
  categories.supernatural,
  categories.custom,
  lineLegend.mixed,
  lineLegend.masked,
];

const TREE_LINE_KEY_LABELS = [
  treeLegend.items.biological,
  treeLegend.items.adoptive,
  treeLegend.items.step,
  treeLegend.items.marriages,
  treeLegend.items.exUnions,
  treeLegend.items.siblings,
  treeLegend.items.guardians,
  treeLegend.items.distant,
  treeLegend.items.conflict,
  treeLegend.side,
];

const STEPS = [
  help.panel.steps.rings,
  help.panel.steps.lines,
  help.panel.steps.counts,
  help.panel.steps.explore,
  help.panel.steps.keyboard,
  help.panel.steps.center,
  help.panel.steps.branches,
  help.panel.steps.zoom,
  help.panel.steps.filters,
  help.panel.steps.spoilers,
];

const TREE_STEPS = [
  help.tree.steps.generations,
  help.tree.steps.scope,
  help.tree.steps.links,
  help.tree.steps.explore,
  help.tree.steps.lines,
];

const GENEALOGY_STEPS = [
  help.genealogy.steps.modes,
  help.genealogy.steps.search,
  help.genealogy.steps.highlight,
  help.genealogy.steps.collapse,
  help.genealogy.steps.lines,
];

function helpRegion(): HTMLElement {
  return screen.getByRole("complementary", { name: help.title });
}

function listedSteps() {
  return within(stepsList())
    .getAllByRole("listitem")
    .map((item) => ({
      text: within(item).getByRole("paragraph").textContent,
      title: within(item).getByRole("heading", { level: 3 }).textContent,
    }));
}

function renderHelp(overrides: Partial<ComponentProps<typeof GraphHelpPanel>> = {}) {
  renderWithProviders(
    <GraphHelpPanel
      fitsCanvas
      id="graph-person-help"
      onClose={vi.fn()}
      onRestoreFocus={vi.fn()}
      open
      reserveColumn={false}
      topic="person"
      widthClass="wide"
      {...overrides}
    />,
  );
}

function stepsList(): HTMLElement {
  const list = within(helpRegion())
    .getAllByRole("list")
    .find((candidate) => within(candidate).queryAllByRole("heading", { level: 3 }).length > 0);
  if (list === undefined) throw new Error("the help steps are not shown");
  return list;
}

describe("GraphHelpPanel beside the map", () => {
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

  it("lists the ten steps in order, each under a level 3 title", () => {
    renderHelp();

    expect(listedSteps().map(({ title }) => title)).toEqual([
      "Кола зв’язків",
      "Основні та всі лінії",
      "Лічильники карти",
      "Дослідження персонажів",
      "Керування з клавіатури",
      "Зміна центру карти",
      "Згортання гілок",
      "Масштабування",
      "Фільтри",
      "Захист від спойлерів",
    ]);
  });

  it.each(STEPS)("explains the $title step with its text", ({ text, title }) => {
    renderHelp();

    const step = within(stepsList())
      .getAllByRole("listitem")
      .find((item) => within(item).queryByRole("heading", { level: 3, name: title }) !== null);

    expect(step).toHaveTextContent(text);
  });

  it("words exploring characters for touch screens as well", () => {
    renderHelp();

    expect(within(stepsList()).getByText(help.panel.steps.explore.touchText)).toBeInTheDocument();
  });

  it("shows the reading context note outside the steps list", () => {
    renderHelp();

    expect(within(helpRegion()).getByText(help.panel.note)).toBeInTheDocument();
    expect(within(stepsList()).queryByText(help.panel.note)).not.toBeInTheDocument();
  });

  it("titles the line key with a level 3 heading", () => {
    renderHelp();

    expect(
      within(helpRegion()).getByRole("heading", { level: 3, name: help.panel.legend.title }),
    ).toBeInTheDocument();
  });

  it("keys all ten line kinds in legend order under that heading", () => {
    renderHelp();

    const lineKey = within(helpRegion()).getByRole("list", { name: help.panel.legend.title });

    expect(
      within(lineKey)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(LINE_KEY_LABELS);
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

describe("GraphHelpPanel on a compact screen", () => {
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

describe("GraphHelpPanel in a reserved column", () => {
  it.each(["medium", "wide"] as const)(
    "keeps the region and its close button out while the help is closed at %s width",
    (widthClass) => {
      renderHelp({ open: false, reserveColumn: true, widthClass });

      expect(screen.queryByRole("complementary", { name: help.title })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: help.panel.close })).not.toBeInTheDocument();
    },
  );

  it.each(["medium", "wide"] as const)(
    "shows the open help inline as a region named after the map help at %s width",
    (widthClass) => {
      renderHelp({ reserveColumn: true, widthClass });

      expect(helpRegion()).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("still opens as a dialog named after the map help on a compact screen", () => {
    renderHelp({ reserveColumn: true, widthClass: "compact" });

    expect(screen.getByRole("dialog", { name: help.title })).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { hidden: true, name: help.title }),
    ).not.toBeInTheDocument();
  });
});

describe("GraphHelpPanel about the family tree", () => {
  it("lists the five tree steps in order, each a level 3 title with its text", () => {
    renderHelp({ topic: "tree" });

    expect(listedSteps()).toEqual(TREE_STEPS);
  });

  it("shows the tree reading context note outside the steps list", () => {
    renderHelp({ topic: "tree" });

    expect(within(helpRegion()).getByText(help.tree.note)).toBeInTheDocument();
    expect(within(stepsList()).queryByText(help.tree.note)).not.toBeInTheDocument();
  });

  it("leaves the person map steps and note out", () => {
    renderHelp({ topic: "tree" });

    for (const text of [
      help.panel.steps.rings.title,
      help.panel.steps.center.title,
      help.panel.steps.branches.title,
      help.panel.steps.spoilers.title,
      help.panel.note,
    ]) {
      expect(within(helpRegion()).queryByText(text)).not.toBeInTheDocument();
    }
  });

  it("titles the tree line key with a level 3 heading", () => {
    renderHelp({ topic: "tree" });

    expect(
      within(helpRegion()).getByRole("heading", { level: 3, name: help.panel.legend.title }),
    ).toBeInTheDocument();
  });

  it("keys all nine tree line kinds in legend order and then the side relative frame", () => {
    renderHelp({ topic: "tree" });

    const lineKey = within(helpRegion()).getByRole("list", { name: help.panel.legend.title });

    expect(
      within(lineKey)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(TREE_LINE_KEY_LABELS);
  });

  it("captions the tree line key below its list", () => {
    renderHelp({ topic: "tree" });

    const lineKey = within(helpRegion()).getByRole("list", { name: help.panel.legend.title });
    const caption = within(helpRegion()).getByText(treeLegend.caption);

    expect(lineKey.compareDocumentPosition(caption)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("describes the dialog with what the tree help covers on a compact screen", () => {
    renderHelp({ topic: "tree", widthClass: "compact" });

    expect(screen.getByRole("dialog", { name: help.title })).toHaveAccessibleDescription(
      help.tree.description,
    );
  });

  it("leaves the whole genealogy steps out of the character branch help", () => {
    renderHelp({ topic: "tree" });

    for (const step of GENEALOGY_STEPS) {
      expect(within(helpRegion()).queryByText(step.title)).not.toBeInTheDocument();
    }
  });
});

describe("GraphHelpPanel about the whole genealogy", () => {
  it("lists the five genealogy steps in order, each a level 3 title with its text", () => {
    renderHelp({ topic: "genealogy" });

    expect(listedSteps()).toEqual(GENEALOGY_STEPS);
  });

  it("shows the genealogy reading context note outside the steps list", () => {
    renderHelp({ topic: "genealogy" });

    expect(within(helpRegion()).getByText(help.genealogy.note)).toBeInTheDocument();
    expect(within(stepsList()).queryByText(help.genealogy.note)).not.toBeInTheDocument();
  });

  it("leaves the character branch steps out", () => {
    renderHelp({ topic: "genealogy" });

    for (const step of TREE_STEPS) {
      expect(within(helpRegion()).queryByText(step.title)).not.toBeInTheDocument();
    }
  });

  it("keys the unknown generation frame in the genealogy wording", () => {
    renderHelp({ topic: "genealogy" });

    const lineKey = within(helpRegion()).getByRole("list", { name: help.panel.legend.title });

    expect(within(lineKey).getByText(treeLegend.genealogy.side)).toBeInTheDocument();
    expect(within(lineKey).queryByText(treeLegend.side)).not.toBeInTheDocument();
  });

  it("closes from its close button and hands the focus back", async () => {
    const onClose = vi.fn();
    const onRestoreFocus = vi.fn();
    renderHelp({ onClose, onRestoreFocus, topic: "genealogy" });

    await userEvent.click(screen.getByRole("button", { name: help.panel.close }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onRestoreFocus).toHaveBeenCalledOnce();
  });

  it("describes the dialog with what the genealogy help covers on a compact screen", () => {
    renderHelp({ topic: "genealogy", widthClass: "compact" });

    expect(screen.getByRole("dialog", { name: help.title })).toHaveAccessibleDescription(
      help.genealogy.description,
    );
  });
});
