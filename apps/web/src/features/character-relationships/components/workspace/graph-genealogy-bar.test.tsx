import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphGenealogyBranch } from "./graph-genealogy-branches";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { GraphGenealogyBar } from "./graph-genealogy-bar";

const copy = messages.relationships.workspace.genealogy;
const toolbarCopy = messages.relationships.workspace.toolbar;

const translateGenealogy = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.genealogy",
});

const ARYA = makeRelationshipGraphNode({
  id: "a1a1a1a1-0000-4000-8000-000000000001",
  name: "Arya Stark",
});

const SANSA = makeRelationshipGraphNode({
  id: "a1a1a1a1-0000-4000-8000-000000000002",
  name: "Sansa Stark",
});

const JON = makeRelationshipGraphNode({
  id: "a1a1a1a1-0000-4000-8000-000000000003",
  name: "Jon Snow",
});

const CERSEI = makeRelationshipGraphNode({
  id: "a1a1a1a1-0000-4000-8000-000000000004",
  name: "Cersei Lannister",
});

const STARK: GraphGenealogyBranch = {
  id: "house-stark",
  kind: "house",
  label: "House Stark",
  memberIds: [ARYA.id, SANSA.id, JON.id],
  tone: 0,
};

const LANNISTER: GraphGenealogyBranch = {
  id: "house-lannister",
  kind: "house",
  label: "House Lannister",
  memberIds: [CERSEI.id],
  tone: 1,
};

const SNOW: GraphGenealogyBranch = {
  id: "family-snow",
  kind: "family",
  label: "Snow",
  memberIds: [JON.id],
  tone: null,
};

const CLEGANE: GraphGenealogyBranch = {
  id: "family-clegane",
  kind: "family",
  label: "Clegane",
  memberIds: [],
  tone: null,
};

function branchItem(label: string) {
  return screen.getByRole("menuitemradio", { name: new RegExp(`^${label}`) });
}

function characterOption(name: string) {
  return screen.getByRole("option", { name: new RegExp(`${name}$`) });
}

async function openBranches(trigger = copy.bar.highlightWithFamilies) {
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  await screen.findByRole("menu");
}

async function openSearch() {
  await userEvent.click(screen.getByRole("button", { name: copy.search.trigger }));
  return screen.findByRole("combobox", { name: copy.search.label });
}

function renderBar(overrides: Partial<ComponentProps<typeof GraphGenealogyBar>> = {}) {
  renderWithProviders(
    <GraphGenealogyBar
      activeBranchId={null}
      branches={[STARK, LANNISTER, SNOW]}
      branchesTriggerId="genealogy-branches"
      characters={[CERSEI, SANSA, JON, ARYA]}
      compact={false}
      hiddenCount={0}
      hiddenIds={new Set()}
      linkTypes={null}
      more={null}
      onBranch={vi.fn()}
      onClearBranch={vi.fn()}
      onFind={vi.fn()}
      onFrameBranch={vi.fn()}
      onShowHidden={vi.fn()}
      {...overrides}
    />,
  );
}

describe("GraphGenealogyBar", () => {
  it("lists only the characters whose name contains the typed part", async () => {
    renderBar();

    await userEvent.type(await openSearch(), "star");

    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(characterOption(ARYA.name)).toBeInTheDocument();
    expect(characterOption(SANSA.name)).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: new RegExp(`${JON.name}$`) }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(copy.search.empty)).not.toBeInTheDocument();
  });

  it("finds the chosen character and closes the search", async () => {
    const onFind = vi.fn();
    renderBar({ onFind });

    await userEvent.type(await openSearch(), "stark");
    await userEvent.click(characterOption(SANSA.name));

    expect(onFind).toHaveBeenCalledExactlyOnceWith(SANSA.id);
    expect(screen.queryByRole("combobox", { name: copy.search.label })).not.toBeInTheDocument();
  });

  it("says nobody was found when no name matches the query", async () => {
    renderBar();

    await userEvent.type(await openSearch(), "Daenerys");

    expect(await screen.findByText(copy.search.empty)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("lines up the search, the highlight, the link types and the more slot in that order", () => {
    renderBar({
      linkTypes: <button type="button">{messages.common.filters.trigger}</button>,
      more: <button aria-label={toolbarCopy.more} type="button" />,
    });

    expect(screen.getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: copy.search.trigger }),
      screen.getByRole("button", { name: copy.bar.highlightWithFamilies }),
      screen.getByRole("button", { name: messages.common.filters.trigger }),
      screen.getByRole("button", { name: toolbarCopy.more }),
    ]);
  });

  it("lists every house with its own member count", async () => {
    renderBar();

    await openBranches();

    expect(screen.getByText(copy.bar.houses)).toBeInTheDocument();
    expect(
      within(branchItem(STARK.label)).getByText(translateGenealogy("bar.members", { count: 3 })),
    ).toBeInTheDocument();
    expect(
      within(branchItem(LANNISTER.label)).getByText(
        translateGenealogy("bar.members", { count: 1 }),
      ),
    ).toBeInTheDocument();
  });

  it("highlights the chosen house", async () => {
    const onBranch = vi.fn();
    renderBar({ onBranch });

    await openBranches();
    await userEvent.click(branchItem(LANNISTER.label));

    expect(onBranch).toHaveBeenCalledExactlyOnceWith(LANNISTER.id);
  });

  it("marks the active group as the checked item of the highlight menu", async () => {
    renderBar({ activeBranchId: STARK.id });

    await openBranches();

    expect(branchItem(STARK.label)).toHaveAttribute("aria-checked", "true");
    expect(branchItem(LANNISTER.label)).toHaveAttribute("aria-checked", "false");
  });

  it("offers to highlight only a house while no separate family exists", async () => {
    renderBar({ branches: [STARK, LANNISTER] });

    await openBranches(copy.bar.highlight);

    expect(screen.getByText(copy.bar.houses)).toBeInTheDocument();
    expect(screen.queryByText(copy.bar.families)).not.toBeInTheDocument();
  });

  it("offers a house or a family and lists the separate families in their own section", async () => {
    renderBar({ branches: [STARK, LANNISTER, SNOW, CLEGANE] });

    await openBranches(copy.bar.highlightWithFamilies);

    expect(screen.getByText(copy.bar.families)).toBeInTheDocument();
    expect(branchItem(SNOW.label)).toBeInTheDocument();
    expect(branchItem(CLEGANE.label)).toBeInTheDocument();
  });

  it("leaves out the houses section when only separate families exist", async () => {
    renderBar({ branches: [SNOW, CLEGANE] });

    await openBranches(copy.bar.highlightWithFamilies);

    expect(screen.getByText(copy.bar.families)).toBeInTheDocument();
    expect(screen.queryByText(copy.bar.houses)).not.toBeInTheDocument();
  });

  it("offers no highlight while the tree has no house or family", () => {
    renderBar({ branches: [] });

    expect(
      screen.queryByRole("button", { name: new RegExp(`^${copy.bar.highlight}`) }),
    ).not.toBeInTheDocument();
  });

  it("shows one chip naming the active group with its members in the tree", () => {
    renderBar({ activeBranchId: STARK.id });

    expect(
      screen.getAllByText(translateGenealogy("bar.activeChip", { count: 3, name: STARK.label })),
    ).toHaveLength(1);
  });

  it("announces the active group with its members in the tree", () => {
    renderBar({ activeBranchId: STARK.id });

    expect(screen.getByRole("status")).toHaveTextContent(
      translateGenealogy("bar.activeStatus", { count: 3, name: STARK.label }),
    );
  });

  it("announces nothing while no group is active", () => {
    renderBar();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("clears the active group from its chip", async () => {
    const onBranch = vi.fn();
    const onClearBranch = vi.fn();
    renderBar({ activeBranchId: STARK.id, onBranch, onClearBranch });

    await userEvent.click(
      screen.getByRole("button", {
        name: translateGenealogy("bar.clearActive", { name: STARK.label }),
      }),
    );

    expect(onClearBranch).toHaveBeenCalledOnce();
    expect(onBranch).not.toHaveBeenCalled();
  });

  it("shows no chip while no group is active", () => {
    renderBar();

    expect(screen.queryByText(new RegExp(STARK.label))).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${copy.bar.clearHighlight}`) }),
    ).not.toBeInTheDocument();
  });

  it("frames the active group that has members in the tree", async () => {
    const onFrameBranch = vi.fn();
    renderBar({ activeBranchId: LANNISTER.id, onFrameBranch });

    await userEvent.click(screen.getByRole("button", { name: copy.bar.frame }));

    expect(onFrameBranch).toHaveBeenCalledExactlyOnceWith(LANNISTER.id);
  });

  it("keeps the chip but offers no framing when the active group has no member in the tree", () => {
    renderBar({ activeBranchId: CLEGANE.id, branches: [STARK, SNOW, CLEGANE] });

    expect(
      screen.getByText(translateGenealogy("bar.activeChip", { count: 0, name: CLEGANE.label })),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: translateGenealogy("bar.clearActive", { name: CLEGANE.label }),
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.bar.frame })).not.toBeInTheDocument();
  });

  it("offers no framing while no group is active", () => {
    renderBar();

    expect(screen.queryByRole("button", { name: copy.bar.frame })).not.toBeInTheDocument();
  });

  it("clears the active group from the highlight menu", async () => {
    const onBranch = vi.fn();
    renderBar({ activeBranchId: STARK.id, onBranch });

    await openBranches();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.bar.clearHighlight }));

    expect(onBranch).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("offers no clearing in the menu while no group is active", async () => {
    renderBar();

    await openBranches();

    expect(
      screen.queryByRole("menuitem", { name: copy.bar.clearHighlight }),
    ).not.toBeInTheDocument();
  });

  it("shows every hidden character with their count", async () => {
    const onShowHidden = vi.fn();
    renderBar({ hiddenCount: 4, onShowHidden });

    const button = screen.getByRole("button", {
      name: translateGenealogy("bar.showHiddenLabel", { count: 4 }),
    });
    expect(button).toHaveTextContent(`${copy.bar.showHidden}4`);
    await userEvent.click(button);

    expect(onShowHidden).toHaveBeenCalledOnce();
  });

  it("offers nothing to show while no character is hidden", () => {
    renderBar({ hiddenCount: 0 });

    expect(
      screen.queryByRole("button", { name: new RegExp(`^${copy.bar.showHidden}`) }),
    ).not.toBeInTheDocument();
  });

  it("names the results list in the reader language", async () => {
    renderBar();

    await userEvent.type(await openSearch(), "star");

    expect(screen.getByRole("listbox", { name: copy.search.listLabel })).toBeInTheDocument();
  });

  it("suggests the language of the record when nobody matches", async () => {
    renderBar();

    await userEvent.type(await openSearch(), "Арія");

    expect(await screen.findByText(copy.search.emptyHint)).toBeInTheDocument();
  });

  it("marks a match hidden in a collapsed branch and still finds it", async () => {
    const onFind = vi.fn();
    renderBar({ hiddenIds: new Set([SANSA.id]), onFind });

    await userEvent.type(await openSearch(), "stark");

    expect(
      within(characterOption(copy.search.collapsed)).getByText(SANSA.name),
    ).toBeInTheDocument();
    expect(
      within(characterOption(ARYA.name)).queryByText(copy.search.collapsed),
    ).not.toBeInTheDocument();
    await userEvent.click(characterOption(copy.search.collapsed));

    expect(onFind).toHaveBeenCalledExactlyOnceWith(SANSA.id);
  });

  it("shrinks to an icon search and a short highlight label when compact", async () => {
    renderBar({ compact: true });

    expect(screen.getByRole("button", { name: copy.search.trigger })).not.toHaveTextContent(
      copy.search.trigger,
    );
    expect(screen.getByRole("button", { name: copy.bar.highlightWithFamilies })).toHaveTextContent(
      new RegExp(`^${copy.bar.highlightShort}$`),
    );
    await openBranches(copy.bar.highlightWithFamilies);

    expect(branchItem(STARK.label)).toBeInTheDocument();
  });
});
