import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphToolbarGenealogy, GraphToolbarNetworkSearch } from "./graph-workspace-toolbar";

import { makeRelationshipGraph } from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { GraphTreeScopeSwitch, GraphWorkspaceToolbar } from "./graph-workspace-toolbar";

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const BOOK_ID = "b0b0b0b0-0000-4000-8000-000000000000";

const CHARACTER_ID = "f0f0f0f0-0000-4000-8000-000000000000";

const FILTERS_TRIGGER_ID = "graph-workspace-filters";

const ROOT_PARTICIPANT: RelationshipParticipant = {
  avatarUrl: null,
  id: CHARACTER_ID,
  name: "Geralt",
};

const GENEALOGY_SEARCH = { treeScope: "full", view: "tree" };

const NETWORK_SEARCH = { view: "network" };

const NETWORK_SEARCH_TRIGGER_ID = "graph-network-search";

const TREE_BRANCH_SEARCH = { treeScope: "branch", view: "tree" };

const TREE_OPTIONS_LABEL = translate("treeOptions.triggerLabel", { enabled: 4, total: 5 });

function makeActions(): GraphWorkspaceState["actions"] {
  return {
    chooseCharacter: vi.fn(),
    clearCharacter: vi.fn(),
    clearNetworkFocus: vi.fn(),
    closePath: vi.fn(),
    exploreFromPath: vi.fn(),
    focusNetworkGroup: vi.fn(),
    makeCenter: vi.fn(),
    openPath: vi.fn(),
    resetFilters: vi.fn(),
    resetMap: vi.fn(),
    resetTreeLinks: vi.fn(),
    setDepth: vi.fn(),
    setFilters: vi.fn(),
    setGenerations: vi.fn(),
    setNetworkGroup: vi.fn(),
    setPathEndpoints: vi.fn(),
    setPersonMode: vi.fn(),
    setTreeOptions: vi.fn(),
    setTreeScope: vi.fn(),
    setView: vi.fn(),
  };
}

function makeGenealogy(overrides: Partial<GraphToolbarGenealogy> = {}): GraphToolbarGenealogy {
  return {
    activeBranchId: null,
    branches: [],
    branchesTriggerId: "genealogy-branches",
    characters: [],
    collapsedBranches: 0,
    hiddenCount: 0,
    hiddenIds: new Set(),
    onBranch: vi.fn(),
    onExpandAll: vi.fn(),
    onFind: vi.fn(),
    ...overrides,
  };
}

function makeNetworkSearch(): GraphToolbarNetworkSearch {
  return {
    blockedNodes: [],
    index: buildNetworkIndex({ graph: makeRelationshipGraph(), grouping: "group" }),
    labelOf: (bucket) => bucket.key,
    onOpenChange: vi.fn(),
    onPickBlocked: vi.fn(),
    onPickCharacter: vi.fn(),
    onPickGroup: vi.fn(),
    triggerId: NETWORK_SEARCH_TRIGGER_ID,
  };
}

function renderToolbar({
  actions = makeActions(),
  search,
  ...overrides
}: Partial<ComponentProps<typeof GraphWorkspaceToolbar>> & {
  search: Record<string, string>;
}) {
  renderWithProviders(
    <GraphWorkspaceToolbar
      actions={actions}
      bookId={BOOK_ID}
      filtersTriggerId={FILTERS_TRIGGER_ID}
      genealogy={null}
      networkSearch={null}
      onTreeOptionsChange={vi.fn()}
      onTreeOptionsReset={vi.fn()}
      params={loadGraphWorkspaceParams(new URLSearchParams(search))}
      rootParticipant={null}
      treeOptions={TREE_SCENE.defaultOptions}
      widthClass="wide"
      {...overrides}
    />,
  );
}

function stubScreenHeight(isShort: boolean) {
  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: vi.fn(),
    matches: media.includes("max-height") ? isShort : false,
    media,
    removeEventListener: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GraphTreeScopeSwitch", () => {
  it("offers the family tree scope set to the character branch", () => {
    renderWithProviders(
      <GraphTreeScopeSwitch
        actions={makeActions()}
        params={loadGraphWorkspaceParams(
          new URLSearchParams({ characterId: CHARACTER_ID, view: "tree" }),
        )}
      />,
    );

    const scope = screen.getByRole("radiogroup", { name: copy.treeScope.label });
    expect(within(scope).getByRole("radio", { name: copy.treeScope.branch })).toBeChecked();
    expect(within(scope).getByRole("radio", { name: copy.treeScope.full })).not.toBeChecked();
  });

  it("switches to the whole genealogy keeping the central character", async () => {
    const setTreeScope = vi.fn();
    renderWithProviders(
      <GraphTreeScopeSwitch
        actions={{ ...makeActions(), setTreeScope }}
        params={loadGraphWorkspaceParams(
          new URLSearchParams({ characterId: CHARACTER_ID, view: "tree" }),
        )}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: copy.treeScope.full }));

    expect(setTreeScope).toHaveBeenCalledExactlyOnceWith({
      characterId: CHARACTER_ID,
      treeScope: "full",
    });
  });
});

describe("GraphWorkspaceToolbar", () => {
  it("hides the central character picker and the generations in the whole genealogy", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID, ...GENEALOGY_SEARCH } });

    expect(screen.queryByRole("combobox", { name: copy.picker.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: copy.generations.label })).not.toBeInTheDocument();
  });

  it("shows the central character picker, the generations and the tree options for a character branch", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH } });

    expect(screen.getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: copy.generations.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: TREE_OPTIONS_LABEL })).toBeInTheDocument();
  });

  it.each<{ entry: string; isShort: boolean; screenHeight: string }>([
    { entry: copy.pathEntry, isShort: false, screenHeight: "a tall" },
    { entry: copy.toolbar.more, isShort: true, screenHeight: "a short" },
  ])(
    "offers only the path entry among the tree controls before a central character is chosen on $screenHeight screen",
    ({ entry, isShort }) => {
      stubScreenHeight(isShort);
      renderToolbar({ search: TREE_BRANCH_SEARCH });

      expect(screen.getByRole("button", { name: entry })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
      expect(screen.queryByRole("combobox", { name: copy.picker.label })).not.toBeInTheDocument();
      expect(screen.queryByRole("group", { name: copy.generations.label })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: TREE_OPTIONS_LABEL })).not.toBeInTheDocument();
    },
  );

  it("keeps expand all focusable but inert when no branch is collapsed", async () => {
    stubScreenHeight(false);
    const genealogy = makeGenealogy();
    renderToolbar({ genealogy, search: GENEALOGY_SEARCH });

    const expandAll = screen.getByRole("button", { name: copy.genealogy.bar.expandAll });
    expect(expandAll).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(expandAll);

    expect(genealogy.onExpandAll).not.toHaveBeenCalled();
  });

  it("counts collapsed branches next to expand all and names the hidden characters", async () => {
    stubScreenHeight(false);
    const genealogy = makeGenealogy({ collapsedBranches: 2, hiddenCount: 14 });
    renderToolbar({ genealogy, search: GENEALOGY_SEARCH });

    const expandAll = screen.getByRole("button", {
      name: translate("genealogy.bar.expandAllLabel", { branches: 2, hidden: 14 }),
    });
    expect(expandAll).toHaveTextContent(translate("genealogy.bar.expandAllCount", { count: 2 }));
    await userEvent.click(expandAll);

    expect(genealogy.onExpandAll).toHaveBeenCalledOnce();
  });

  it("groups expand all and the path search into one menu on a short screen", async () => {
    stubScreenHeight(true);
    const actions = makeActions();
    const genealogy = makeGenealogy({ collapsedBranches: 1, hiddenCount: 3 });
    renderToolbar({ actions, genealogy, search: GENEALOGY_SEARCH });

    expect(
      screen.queryByRole("button", {
        name: translate("genealogy.bar.expandAllLabel", { branches: 1, hidden: 3 }),
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.pathEntry })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.toolbar.more }));
    const menu = await screen.findByRole("menu");
    const [expandAll] = within(menu).getAllByRole("menuitem");
    expect(expandAll).toHaveTextContent(translate("genealogy.bar.expandAllCount", { count: 1 }));
    expect(expandAll).toHaveTextContent(translate("genealogy.bar.hiddenCharacters", { count: 3 }));
    await userEvent.click(within(menu).getByRole("menuitem", { name: copy.pathEntry }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({ from: null });
  });

  it("marks the link filter changed from the defaults and warns about hidden characters", async () => {
    stubScreenHeight(false);
    const onTreeOptionsReset = vi.fn();
    renderToolbar({
      onTreeOptionsReset,
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, marriages: false },
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("treeOptions.triggerLabelChanged", { changed: 1, enabled: 3, total: 5 }),
      }),
    );
    const options = await screen.findByRole("dialog", { name: copy.treeOptions.trigger });

    expect(within(options).getByText(copy.treeOptions.changedOff)).toBeInTheDocument();
    expect(within(options).getByText(copy.treeOptions.hidesCharacters)).toBeInTheDocument();
    await userEvent.click(within(options).getByRole("button", { name: copy.treeOptions.reset }));

    expect(onTreeOptionsReset).toHaveBeenCalledOnce();
  });

  it("keeps the defaults reset inert while nothing differs from the defaults", async () => {
    stubScreenHeight(false);
    const onTreeOptionsReset = vi.fn();
    renderToolbar({ onTreeOptionsReset, search: GENEALOGY_SEARCH });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("treeOptions.triggerLabel", { enabled: 4, total: 5 }),
      }),
    );
    const options = await screen.findByRole("dialog", { name: copy.treeOptions.trigger });
    const reset = within(options).getByRole("button", { name: copy.treeOptions.reset });
    expect(reset).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(reset);

    expect(onTreeOptionsReset).not.toHaveBeenCalled();
    expect(within(options).queryByText(copy.treeOptions.changedOff)).not.toBeInTheDocument();
  });

  it("offers the network search with a visible label next to the grouping", () => {
    stubScreenHeight(false);
    renderToolbar({ networkSearch: makeNetworkSearch(), search: NETWORK_SEARCH });

    const trigger = screen.getByRole("button", { name: copy.networkSearch.trigger });
    expect(trigger).toHaveTextContent(copy.networkSearch.trigger);
    expect(screen.getByRole("combobox", { name: copy.grouping.label })).toBeInTheDocument();
  });

  it("shrinks the network search to an icon button at compact width", () => {
    stubScreenHeight(false);
    renderToolbar({
      networkSearch: makeNetworkSearch(),
      search: NETWORK_SEARCH,
      widthClass: "compact",
    });

    const trigger = screen.getByRole("button", { name: copy.networkSearch.trigger });
    expect(trigger).not.toHaveTextContent(copy.networkSearch.trigger);
  });

  it("puts the network search id on its trigger so the focus can return there", () => {
    stubScreenHeight(false);
    renderToolbar({ networkSearch: makeNetworkSearch(), search: NETWORK_SEARCH });

    expect(screen.getByRole("button", { name: copy.networkSearch.trigger })).toHaveAttribute(
      "id",
      NETWORK_SEARCH_TRIGGER_ID,
    );
  });

  it("leaves the network search out while the map offers none", () => {
    stubScreenHeight(false);
    renderToolbar({ networkSearch: null, search: NETWORK_SEARCH });

    expect(screen.getByRole("combobox", { name: copy.grouping.label })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.networkSearch.trigger }),
    ).not.toBeInTheDocument();
  });

  it("opens the path from the toolbar starting at the central character", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, search: { characterId: CHARACTER_ID } });

    await userEvent.click(screen.getByRole("button", { name: copy.pathEntry }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({
      from: CHARACTER_ID,
      origin: "toolbar",
    });
  });

  it("opens the path from the toolbar with no start while there is no central character", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, search: {} });

    await userEvent.click(screen.getByRole("button", { name: copy.pathEntry }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({ from: null, origin: "toolbar" });
  });

  it("clears the central character from its clear button", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID },
    });

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clear }));

    expect(actions.clearCharacter).toHaveBeenCalledOnce();
  });

  it("leaves the focus off the central character picker after clearing it in a character branch", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clear }));

    expect(actions.clearCharacter).toHaveBeenCalledOnce();
    expect(screen.getByRole("combobox", { name: copy.picker.label })).not.toHaveFocus();
  });

  it("leaves the focus off the central character picker after clearing it in the person view", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID },
    });

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clear }));

    expect(actions.clearCharacter).toHaveBeenCalledOnce();
    expect(screen.getByRole("combobox", { name: copy.picker.label })).not.toHaveFocus();
  });

  it("offers only the path search among the person controls before a central character is chosen", () => {
    stubScreenHeight(false);
    renderToolbar({ search: {} });

    expect(screen.getByRole("button", { name: copy.pathEntry })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: copy.picker.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: copy.depth.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.filters.trigger })).not.toBeInTheDocument();
  });

  it("offers the central character picker, the depth and the filters once a character is central", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: copy.depth.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.filters.trigger })).toBeInTheDocument();
  });

  it("leaves the clear button out while the central character is not resolved yet", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.queryByRole("button", { name: copy.picker.clear })).not.toBeInTheDocument();
  });

  it("marks the person filters trigger as opening a dialog", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("button", { name: copy.filters.trigger })).toHaveAttribute(
      "aria-haspopup",
      "dialog",
    );
  });

  it("opens the link filters sheet from the person filters trigger", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    await userEvent.click(screen.getByRole("button", { name: copy.filters.trigger }));

    expect(
      await screen.findByRole("dialog", { name: copy.filters.panel.title }),
    ).toBeInTheDocument();
  });

  it("marks the person filters trigger expanded once its sheet opens", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });
    const trigger = screen.getByRole("button", { name: copy.filters.trigger });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("points the person filters trigger at the sheet it opens", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });
    const trigger = screen.getByRole("button", { name: copy.filters.trigger });

    await userEvent.click(trigger);

    const sheet = await screen.findByRole("dialog", { name: copy.filters.panel.title });
    expect(trigger).toHaveAttribute("aria-controls", sheet.id);
  });

  it("puts the filters trigger id on the person filters trigger so the focus can return there", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("button", { name: copy.filters.trigger })).toHaveAttribute(
      "id",
      FILTERS_TRIGGER_ID,
    );
  });

  it("keeps the filters popover instead of the sheet in the network view", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: NETWORK_SEARCH });

    await userEvent.click(screen.getByRole("button", { name: copy.filters.trigger }));

    expect(await screen.findByRole("group", { name: copy.filters.categories })).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: copy.filters.panel.title }),
    ).not.toBeInTheDocument();
  });

  it("leaves the help popover out of the person view", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
  });

  it.each<{ search: Record<string, string>; view: string }>([
    { search: { view: "tree" }, view: "family tree start" },
    { search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH }, view: "family branch" },
    { search: GENEALOGY_SEARCH, view: "genealogy" },
    { search: NETWORK_SEARCH, view: "network" },
  ])("leaves the help popover out of the $view view", ({ search }) => {
    stubScreenHeight(false);
    renderToolbar({ search });

    expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
  });

  it("hides the map reset while the map keeps its defaults", () => {
    stubScreenHeight(false);
    renderToolbar({ search: {} });

    expect(screen.queryByRole("button", { name: copy.toolbar.resetMap })).not.toBeInTheDocument();
  });

  it.each<{ search: Record<string, string>; trigger: string }>([
    { search: { characterId: CHARACTER_ID }, trigger: "a central character" },
    { search: { categories: "family" }, trigger: "a category" },
    { search: { types: "friend_of" }, trigger: "a type" },
    { search: { depth: "3" }, trigger: "depth 3" },
  ])("offers the map reset once the map has $trigger", ({ search }) => {
    stubScreenHeight(false);
    renderToolbar({ search });

    expect(screen.getByRole("button", { name: copy.toolbar.resetMap })).toBeInTheDocument();
  });

  it("resets the map from its button", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, search: { depth: "3" } });

    await userEvent.click(screen.getByRole("button", { name: copy.toolbar.resetMap }));

    expect(actions.resetMap).toHaveBeenCalledOnce();
  });

  it.each<{ search: Record<string, string>; view: string }>([
    { search: { ...NETWORK_SEARCH, types: "friend_of" }, view: "network" },
    { search: { characterId: CHARACTER_ID, depth: "3", view: "tree" }, view: "tree" },
  ])("leaves the map reset out of the $view view", ({ search }) => {
    stubScreenHeight(false);
    renderToolbar({ search });

    expect(screen.queryByRole("button", { name: copy.toolbar.resetMap })).not.toBeInTheDocument();
  });
});
