import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { act, createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphNetworkPanels } from "./graph-network-panel";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { GraphToolbarGenealogy, GraphToolbarMapSearch } from "./graph-workspace-toolbar";

import {
  makeRelationshipGraph,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { GraphTreeScopeSwitch } from "./graph-tree-scope-switch";
import { GraphWorkspaceToolbar } from "./graph-workspace-toolbar";

const copy = messages.relationships.workspace;

const filtersCopy = messages.common.filters;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const translateFilters = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

const BOOK_ID = "b0b0b0b0-0000-4000-8000-000000000000";

const CHARACTER_ID = "f0f0f0f0-0000-4000-8000-000000000000";

const FILTERS_TRIGGER_ID = "graph-workspace-filters";

const GRAPH_NETWORK_PANEL_ID = "graph-network-panel";

const ROOT_PARTICIPANT: RelationshipParticipant = {
  avatarUrl: null,
  id: CHARACTER_ID,
  name: "Geralt",
};

const GENEALOGY_SEARCH = { treeScope: "full", view: "tree" };

const GENERATIONS_VALUE = translate("generations.value", { down: 2, up: 2 });

const GENERATIONS_TRIGGER = translate("generations.triggerName", { value: GENERATIONS_VALUE });

const NETWORK_SEARCH = { view: "network" };

const NETWORK_GROUP = { key: "0d0d0d0d-0000-4000-8000-000000000001", label: "House Stark" };

const networkCopy = copy.networkControls;

const NETWORK_NAMES = {
  filters: filtersCopy.trigger,
  path: copy.pathEntry,
  search: copy.networkSearch.label,
} as const;

const TREE_BRANCH_SEARCH = { treeScope: "branch", view: "tree" };

const TREE_OPTIONS_LABEL = filtersCopy.trigger;

async function chooseSheetOption(sheet: HTMLElement, field: string, option: string) {
  await userEvent.click(within(sheet).getByRole("button", { name: field }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

function generationsTrigger(shown: { down: number; up: number }): string {
  return translate("generations.triggerName", { value: translate("generations.value", shown) });
}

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
    openTree: vi.fn(),
    resetFilters: vi.fn(),
    resetMap: vi.fn(),
    resetNetworkFilters: vi.fn(),
    resetNetworkMap: vi.fn(),
    resetTreeLinks: vi.fn(),
    setDepth: vi.fn(),
    setFilters: vi.fn(),
    setGenerations: vi.fn(),
    setNetworkFilters: vi.fn(),
    setPathEndpoints: vi.fn(),
    setPersonLines: vi.fn(),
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
    hiddenCount: 0,
    hiddenIds: new Set(),
    onBranch: vi.fn(),
    onClearBranch: vi.fn(),
    onFind: vi.fn(),
    onFrameBranch: vi.fn(),
    onShowHidden: vi.fn(),
    ...overrides,
  };
}

function makeMapSearch(): GraphToolbarMapSearch {
  const node = makeRelationshipGraphNode({ id: CHARACTER_ID, name: ROOT_PARTICIPANT.name });
  const root = { branchSize: 0, canCollapse: false, canExpand: false, hop: 0, isRoot: true, node };
  return {
    map: {
      characters: new Map([[node.id, root]]),
      connections: [],
      edges: [],
      rootId: node.id,
      selectedId: null,
    },
    onClear: vi.fn(),
    onSelect: vi.fn(),
  };
}

function makeNetwork(overrides: Partial<GraphToolbarNetwork> = {}): GraphToolbarNetwork {
  return {
    filterGroups: [NETWORK_GROUP],
    panels: makeNetworkPanels(),
    resetKey: 0,
    search: {
      blockedBuckets: [],
      blockedGroupOf: () => null,
      blockedNodes: [],
      index: buildNetworkIndex({ graph: makeRelationshipGraph() }),
      inputRef: createRef<HTMLInputElement>(),
      isPartial: false,
      labelOf: (bucket) => bucket.key,
      onPickBlocked: vi.fn(),
      onPickBlockedGroup: vi.fn(),
      onPickCharacter: vi.fn(),
      onPickGroup: vi.fn(),
    },
    ...overrides,
  };
}

function makeNetworkPanels(overrides: Partial<GraphNetworkPanels> = {}): GraphNetworkPanels {
  return {
    active: null,
    isFocusRestored: false,
    onClose: vi.fn(),
    onOpen: vi.fn(),
    onRestoreFocus: vi.fn(),
    ...overrides,
  };
}

async function openGenerations(triggerName: string): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: triggerName }));
  return screen.findByRole("dialog", { name: copy.generations.title });
}

async function openTreeFilters(triggerName: string): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: triggerName }));
  return screen.findByRole("dialog", { name: filtersCopy.title });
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
      immersive={false}
      mapSearch={null}
      network={null}
      onTreeOptionsChange={vi.fn()}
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
    expect(screen.queryByRole("button", { name: GENERATIONS_TRIGGER })).not.toBeInTheDocument();
  });

  it("shows the central character picker, the generations and the tree options for a character branch", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH } });

    expect(screen.getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: GENERATIONS_TRIGGER })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: TREE_OPTIONS_LABEL })).toBeInTheDocument();
  });

  it("puts the scope switch, the central character and the generations in the tree group", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    const tree = screen.getByRole("group", { name: copy.toolbar.sections.tree });
    expect(
      within(tree).getByRole("radiogroup", { name: copy.treeScope.label }),
    ).toBeInTheDocument();
    expect(within(tree).getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(within(tree).getByRole("button", { name: GENERATIONS_TRIGGER })).toBeInTheDocument();
  });

  it("captions the central character of the branch above its name", () => {
    stubScreenHeight(false);
    renderToolbar({
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    const picker = screen.getByRole("combobox", { name: copy.picker.label });
    expect(picker).toHaveTextContent(copy.picker.label);
    expect(picker).toHaveTextContent(ROOT_PARTICIPANT.name);
  });

  it("puts the tree search, the filters and the path search in the search and view group", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    const searchAndView = screen.getByRole("group", { name: copy.toolbar.sections.searchAndView });
    expect(
      within(searchAndView).getByRole("button", { name: copy.treeSearch.trigger }),
    ).toBeInTheDocument();
    expect(
      within(searchAndView).getByRole("button", { name: TREE_OPTIONS_LABEL }),
    ).toBeInTheDocument();
    expect(within(searchAndView).getByRole("button", { name: copy.pathEntry })).toBeInTheDocument();
  });

  it("puts the more menu in place of the path search in the search and view group on a short screen", () => {
    stubScreenHeight(true);
    renderToolbar({
      mapSearch: makeMapSearch(),
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    const searchAndView = screen.getByRole("group", { name: copy.toolbar.sections.searchAndView });
    expect(
      within(searchAndView).getByRole("button", { name: copy.toolbar.more }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.pathEntry })).not.toBeInTheDocument();
  });

  it("leaves the scope switch out of the branch toolbar in full screen", () => {
    stubScreenHeight(false);
    renderToolbar({
      immersive: true,
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH },
    });

    expect(screen.getByRole("group", { name: copy.toolbar.sections.tree })).toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: copy.treeScope.label }),
    ).not.toBeInTheDocument();
  });

  it("names the person map search by its own copy, not by the tree search", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      rootParticipant: ROOT_PARTICIPANT,
      search: { characterId: CHARACTER_ID },
    });

    expect(screen.getByRole("button", { name: copy.mapSearch.trigger })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.treeSearch.trigger })).not.toBeInTheDocument();
  });

  it("names the generations button by the generations shown up and down", () => {
    stubScreenHeight(false);
    renderToolbar({
      search: { characterId: CHARACTER_ID, treeDown: "3", treeUp: "1", ...TREE_BRANCH_SEARCH },
    });

    expect(
      screen.getByRole("button", { name: generationsTrigger({ down: 3, up: 1 }) }),
    ).toBeInTheDocument();
  });

  it.each(["wide", "compact"] as const)(
    "shows the generations caption and the generations shown on the button at %s width",
    (widthClass) => {
      stubScreenHeight(false);
      renderToolbar({ search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH }, widthClass });

      const trigger = screen.getByRole("button", { name: GENERATIONS_TRIGGER });
      expect(trigger).toHaveTextContent(copy.generations.caption);
      expect(trigger).toHaveTextContent(GENERATIONS_VALUE);
    },
  );

  it("opens the generations dialog described by its hint", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH } });

    const dialog = await openGenerations(GENERATIONS_TRIGGER);

    expect(dialog).toHaveAccessibleDescription(copy.generations.hint);
  });

  it("checks the generations shown in each direction", async () => {
    stubScreenHeight(false);
    renderToolbar({
      search: { characterId: CHARACTER_ID, treeDown: "3", treeUp: "1", ...TREE_BRANCH_SEARCH },
    });

    const dialog = await openGenerations(generationsTrigger({ down: 3, up: 1 }));

    const ancestors = within(dialog).getByRole("radiogroup", { name: copy.generations.ancestors });
    const descendants = within(dialog).getByRole("radiogroup", {
      name: copy.generations.descendants,
    });
    expect(within(ancestors).getByRole("radio", { checked: true })).toHaveAccessibleName(
      copy.generations.options.ancestors.parents,
    );
    expect(within(descendants).getByRole("radio", { checked: true })).toHaveAccessibleName(
      copy.generations.options.descendants.greatGrandchildren,
    );
  });

  it.each([
    {
      direction: "ancestors",
      label: copy.generations.ancestors,
      options: [
        copy.generations.options.ancestors.parents,
        copy.generations.options.ancestors.grandparents,
        copy.generations.options.ancestors.greatGrandparents,
      ],
    },
    {
      direction: "descendants",
      label: copy.generations.descendants,
      options: [
        copy.generations.options.descendants.children,
        copy.generations.options.descendants.grandchildren,
        copy.generations.options.descendants.greatGrandchildren,
      ],
    },
  ])(
    "offers the $direction in words from the nearest generation to the farthest",
    async ({ label, options }) => {
      stubScreenHeight(false);
      renderToolbar({ search: { characterId: CHARACTER_ID, ...TREE_BRANCH_SEARCH } });

      const dialog = await openGenerations(GENERATIONS_TRIGGER);

      const choice = within(dialog).getByRole("radiogroup", { name: label });
      expect(within(choice).getAllByRole("radio")).toEqual(
        options.map((name) => within(choice).getByRole("radio", { name })),
      );
    },
  );

  it("changes only the ancestors when the parents alone are chosen and keeps the dialog open", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      search: { characterId: CHARACTER_ID, treeDown: "3", treeUp: "2", ...TREE_BRANCH_SEARCH },
    });

    const dialog = await openGenerations(generationsTrigger({ down: 3, up: 2 }));
    const ancestors = within(dialog).getByRole("radiogroup", { name: copy.generations.ancestors });
    await userEvent.click(
      within(ancestors).getByRole("radio", { name: copy.generations.options.ancestors.parents }),
    );

    expect(actions.setGenerations).toHaveBeenCalledExactlyOnceWith({ treeDown: 3, treeUp: 1 });
    expect(screen.getByRole("dialog", { name: copy.generations.title })).toBeInTheDocument();
  });

  it("changes only the descendants when the great-grandchildren are chosen", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      search: { characterId: CHARACTER_ID, treeDown: "2", treeUp: "1", ...TREE_BRANCH_SEARCH },
    });

    const dialog = await openGenerations(generationsTrigger({ down: 2, up: 1 }));
    const descendants = within(dialog).getByRole("radiogroup", {
      name: copy.generations.descendants,
    });
    await userEvent.click(
      within(descendants).getByRole("radio", {
        name: copy.generations.options.descendants.greatGrandchildren,
      }),
    );

    expect(actions.setGenerations).toHaveBeenCalledExactlyOnceWith({ treeDown: 3, treeUp: 1 });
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
      expect(screen.queryByRole("button", { name: GENERATIONS_TRIGGER })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: TREE_OPTIONS_LABEL })).not.toBeInTheDocument();
    },
  );

  it("lines up the character search, the highlight, the link types and the more menu in the whole genealogy", () => {
    stubScreenHeight(false);
    renderToolbar({
      genealogy: makeGenealogy({
        branches: [
          { id: "house-stark", kind: "house", label: "House Stark", memberIds: [], tone: 0 },
        ],
      }),
      search: GENEALOGY_SEARCH,
    });

    expect(screen.getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: copy.genealogy.search.trigger }),
      screen.getByRole("button", { name: copy.genealogy.bar.highlight }),
      screen.getByRole("button", { name: TREE_OPTIONS_LABEL }),
      screen.getByRole("button", { name: copy.toolbar.more }),
    ]);
  });

  it("shows every hidden character from the whole genealogy toolbar", async () => {
    stubScreenHeight(false);
    const genealogy = makeGenealogy({ hiddenCount: 14 });
    renderToolbar({ genealogy, search: GENEALOGY_SEARCH });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("genealogy.bar.showHiddenLabel", { count: 14 }),
      }),
    );

    expect(genealogy.onShowHidden).toHaveBeenCalledOnce();
  });

  it("keeps the path search in the more menu of the whole genealogy on a wide tall screen", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, genealogy: makeGenealogy(), search: GENEALOGY_SEARCH });

    expect(screen.queryByRole("button", { name: copy.pathEntry })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.toolbar.more }));
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByRole("menuitem", { name: copy.pathEntry }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({ from: null });
  });

  it.each([
    { genealogy: null, scope: "family branch", search: TREE_BRANCH_SEARCH },
    { genealogy: makeGenealogy(), scope: "whole genealogy", search: GENEALOGY_SEARCH },
  ])(
    "starts the path at the central character from the compact $scope menu",
    async ({ genealogy, search }) => {
      stubScreenHeight(false);
      const actions = makeActions();
      renderToolbar({
        actions,
        genealogy,
        search: { characterId: CHARACTER_ID, ...search },
        widthClass: "compact",
      });

      await userEvent.click(screen.getByRole("button", { name: copy.toolbar.more }));
      const menu = await screen.findByRole("menu");
      await userEvent.click(within(menu).getByRole("menuitem", { name: copy.pathEntry }));

      expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({ from: CHARACTER_ID });
    },
  );

  it("counts the tree links changed from the defaults in a badge hidden from the filters name", () => {
    stubScreenHeight(false);
    renderToolbar({
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, marriages: false },
    });

    const trigger = screen.getByRole("button", {
      name: translateFilters("triggerCount", { count: 1 }),
    });

    expect(within(trigger).getByText("1")).toHaveAttribute("aria-hidden", "true");
  });

  it("counts every changed tree link as one filter", () => {
    stubScreenHeight(false);
    renderToolbar({
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, exUnions: true, marriages: false },
    });

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("warns that hiding the only tree link of a character hides the character too", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });

    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    expect(within(options).getByText(copy.treeOptions.hidesCharacters)).toBeInTheDocument();
  });

  it("describes siblings, guardians and other relatives with their hints", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });

    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    expect(
      within(options).getByRole("checkbox", { name: copy.treeOptions.siblings }),
    ).toHaveAccessibleDescription(copy.treeOptions.hints.siblings);
    expect(
      within(options).getByRole("checkbox", { name: copy.treeOptions.guardians }),
    ).toHaveAccessibleDescription(copy.treeOptions.hints.guardians);
    expect(
      within(options).getByRole("checkbox", { name: copy.treeOptions.distant }),
    ).toHaveAccessibleDescription(copy.treeOptions.hints.distant);
  });

  it("leaves marriages and former marriages without a hint", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });

    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    expect(
      within(options).getByRole("checkbox", { name: copy.treeOptions.marriages }),
    ).not.toHaveAccessibleDescription();
    expect(
      within(options).getByRole("checkbox", { name: copy.treeOptions.exUnions }),
    ).not.toHaveAccessibleDescription();
  });

  it("toggles a tree link from a click on its hint", async () => {
    stubScreenHeight(false);
    const onTreeOptionsChange = vi.fn();
    renderToolbar({ onTreeOptionsChange, search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    await userEvent.click(within(options).getByText(copy.treeOptions.hints.guardians));
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    expect(onTreeOptionsChange).toHaveBeenCalledExactlyOnceWith({
      distant: true,
      exUnions: false,
      guardians: false,
      marriages: true,
      siblings: true,
    });
  });

  it("applies an unchecked tree link only from the apply button", async () => {
    stubScreenHeight(false);
    const onTreeOptionsChange = vi.fn();
    renderToolbar({ onTreeOptionsChange, search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    await userEvent.click(
      within(options).getByRole("checkbox", { name: copy.treeOptions.marriages }),
    );
    expect(onTreeOptionsChange).not.toHaveBeenCalled();
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    expect(onTreeOptionsChange).toHaveBeenCalledExactlyOnceWith({
      distant: true,
      exUnions: false,
      guardians: true,
      marriages: false,
      siblings: true,
    });
  });

  it("closes the tree filters once they are applied", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
  });

  it("enables the tree links reset only once the draft differs from the defaults", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);
    const reset = within(options).getByRole("button", { name: filtersCopy.reset });
    expect(reset).toBeDisabled();

    await userEvent.click(
      within(options).getByRole("checkbox", { name: copy.treeOptions.marriages }),
    );

    expect(reset).toBeEnabled();
  });

  it("enables the tree links reset at once when the applied links differ from the defaults", async () => {
    stubScreenHeight(false);
    renderToolbar({
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, marriages: false },
    });

    const options = await openTreeFilters(translateFilters("triggerCount", { count: 1 }));

    expect(within(options).getByRole("button", { name: filtersCopy.reset })).toBeEnabled();
  });

  it("applies the defaults only after a reset of the applied tree links", async () => {
    stubScreenHeight(false);
    const onTreeOptionsChange = vi.fn();
    renderToolbar({
      onTreeOptionsChange,
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, marriages: false },
    });
    const options = await openTreeFilters(translateFilters("triggerCount", { count: 1 }));

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.reset }));
    expect(onTreeOptionsChange).not.toHaveBeenCalled();
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    expect(onTreeOptionsChange).toHaveBeenCalledExactlyOnceWith({
      distant: true,
      exUnions: false,
      guardians: true,
      marriages: true,
      siblings: true,
    });
  });

  it("moves the focus to the apply button once the tree links are reset", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);
    await userEvent.click(
      within(options).getByRole("checkbox", { name: copy.treeOptions.exUnions }),
    );

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.reset }));

    expect(within(options).getByRole("button", { name: filtersCopy.reset })).toBeDisabled();
    expect(within(options).getByRole("button", { name: filtersCopy.apply })).toHaveFocus();
  });

  it("puts a draft changed from the defaults back to the defaults on reset", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: GENEALOGY_SEARCH });
    const options = await openTreeFilters(TREE_OPTIONS_LABEL);
    const exUnions = within(options).getByRole("checkbox", { name: copy.treeOptions.exUnions });
    const marriages = within(options).getByRole("checkbox", { name: copy.treeOptions.marriages });
    await userEvent.click(exUnions);
    await userEvent.click(marriages);
    expect(exUnions).toBeChecked();
    expect(marriages).not.toBeChecked();

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.reset }));

    expect(exUnions).not.toBeChecked();
    expect(marriages).toBeChecked();
  });

  it("changes nothing when the tree links are applied unchanged", async () => {
    stubScreenHeight(false);
    const onTreeOptionsChange = vi.fn();
    renderToolbar({
      onTreeOptionsChange,
      search: GENEALOGY_SEARCH,
      treeOptions: { ...TREE_SCENE.defaultOptions, marriages: false },
    });
    const options = await openTreeFilters(translateFilters("triggerCount", { count: 1 }));

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
    expect(onTreeOptionsChange).not.toHaveBeenCalled();
  });

  it("lays the network toolbar out as the filters and the path search", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    const buttons = screen.getAllByRole("button");
    expect(
      [NETWORK_NAMES.filters, NETWORK_NAMES.path].map((name) =>
        buttons.indexOf(screen.getByRole("button", { name })),
      ),
    ).toEqual([0, 1]);
    expect(buttons).toHaveLength(2);
  });

  it("leaves the map help out of the network toolbar", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
  });

  it("puts the search field before the network buttons", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    const search = screen.getByRole("combobox", { name: NETWORK_NAMES.search });
    const filters = screen.getByRole("button", { name: NETWORK_NAMES.filters });

    expect(search.compareDocumentPosition(filters)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("offers a typed search field in place of the old grouping select", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    expect(screen.getByRole("combobox", { name: NETWORK_NAMES.search })).toHaveAttribute(
      "placeholder",
      copy.networkSearch.placeholder,
    );
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
  });

  it("counts the active filters on the network filters button", () => {
    stubScreenHeight(false);
    renderToolbar({
      network: makeNetwork(),
      search: { ...NETWORK_SEARCH, categories: "family,romantic", types: "friend_of" },
    });

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NETWORK_NAMES.filters })).not.toBeInTheDocument();
  });

  it("opens the path search from the network toolbar with no start", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, network: makeNetwork(), search: NETWORK_SEARCH });

    await userEvent.click(screen.getByRole("button", { name: NETWORK_NAMES.path }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({ from: null, origin: "toolbar" });
  });

  it("puts the filters trigger id on the network filters button", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    expect(screen.getByRole("button", { name: NETWORK_NAMES.filters })).toHaveAttribute(
      "id",
      FILTERS_TRIGGER_ID,
    );
  });

  it("shows the path search name as a tooltip once its button takes focus at compact width", async () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH, widthClass: "compact" });
    const button = screen.getByRole("button", { name: NETWORK_NAMES.path });

    act(() => button.focus());

    expect(await screen.findByRole("tooltip", { name: NETWORK_NAMES.path })).toBeInTheDocument();
    expect(button).not.toHaveAttribute("title");
  });

  it("keeps the network filters button named by its visible text at compact width", () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH, widthClass: "compact" });

    expect(screen.getByRole("button", { name: NETWORK_NAMES.filters })).toHaveTextContent(
      NETWORK_NAMES.filters,
    );
  });

  it("never points the network filters button at the side panel", () => {
    stubScreenHeight(false);
    renderToolbar({
      network: makeNetwork({ panels: makeNetworkPanels({ active: "help" }) }),
      search: NETWORK_SEARCH,
    });

    expect(screen.getByRole("button", { name: NETWORK_NAMES.filters })).not.toHaveAttribute(
      "aria-controls",
      GRAPH_NETWORK_PANEL_ID,
    );
  });

  it("closes the open side panel once the network filters open", async () => {
    stubScreenHeight(false);
    const panels = makeNetworkPanels({ active: "help" });
    renderToolbar({ network: makeNetwork({ panels }), search: NETWORK_SEARCH });

    await userEvent.click(screen.getByRole("button", { name: NETWORK_NAMES.filters }));

    expect(panels.onClose).toHaveBeenCalledOnce();
    expect(panels.onOpen).not.toHaveBeenCalled();
  });

  it("opens the network filters as a sheet that says which links the map shows", async () => {
    stubScreenHeight(false);
    renderToolbar({ network: makeNetwork(), search: NETWORK_SEARCH });

    await userEvent.click(screen.getByRole("button", { name: NETWORK_NAMES.filters }));

    expect(
      await screen.findByRole("dialog", { name: filtersCopy.title }),
    ).toHaveAccessibleDescription(expect.stringContaining(networkCopy.filters.lead));
  });

  it("applies the chosen groups, roles, categories and types from the network filters", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({ actions, network: makeNetwork(), search: NETWORK_SEARCH });
    await userEvent.click(screen.getByRole("button", { name: NETWORK_NAMES.filters }));
    const sheet = await screen.findByRole("dialog", { name: filtersCopy.title });

    await chooseSheetOption(sheet, networkCopy.filters.groups.label, NETWORK_GROUP.label);
    await chooseSheetOption(
      sheet,
      networkCopy.filters.roles.label,
      messages.characters.importance.major,
    );
    await chooseSheetOption(
      sheet,
      copy.filters.panel.categories,
      messages.relationships.categories.family,
    );
    await userEvent.click(within(sheet).getByRole("button", { name: filtersCopy.apply }));

    expect(actions.setNetworkFilters).toHaveBeenCalledExactlyOnceWith({
      categories: ["family"],
      networkGroups: [NETWORK_GROUP.key],
      networkRoles: ["major"],
      types: [],
    });
    expect(actions.setFilters).not.toHaveBeenCalled();
  });

  it("sets the default network filters, not the person filters, once a reset is applied", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      network: makeNetwork(),
      search: { ...NETWORK_SEARCH, types: "friend_of" },
    });
    await userEvent.click(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 1 }) }),
    );
    const sheet = await screen.findByRole("dialog", { name: filtersCopy.title });

    await userEvent.click(within(sheet).getByRole("button", { name: filtersCopy.reset }));
    expect(actions.setNetworkFilters).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: filtersCopy.apply }));

    expect(actions.setNetworkFilters).toHaveBeenCalledExactlyOnceWith({
      categories: [],
      networkGroups: [],
      networkRoles: [],
      types: [],
    });
    expect(actions.setFilters).not.toHaveBeenCalled();
  });

  it("offers only the path search while the map offers no network", () => {
    stubScreenHeight(false);
    renderToolbar({ network: null, search: NETWORK_SEARCH });

    expect(
      screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
    ).toEqual([NETWORK_NAMES.path]);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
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

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clearCenter }));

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

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clearCenter }));

    expect(actions.clearCharacter).toHaveBeenCalledOnce();
    expect(screen.getByRole("combobox", { name: copy.picker.caption })).not.toHaveFocus();
  });

  it("offers only the path search among the person controls before a central character is chosen", () => {
    stubScreenHeight(false);
    renderToolbar({ search: {} });

    expect(screen.getByRole("button", { name: copy.pathEntry })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: copy.picker.caption })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: copy.depth.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: filtersCopy.trigger })).not.toBeInTheDocument();
  });

  it("offers the central character picker, the depth and the filters once a character is central", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("combobox", { name: copy.picker.caption })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: copy.depth.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toBeInTheDocument();
  });

  it("leaves the clear button out while the central character is not resolved yet", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.queryByRole("button", { name: copy.picker.clearCenter })).not.toBeInTheDocument();
  });

  it("marks the person filters trigger as opening a dialog", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveAttribute(
      "aria-haspopup",
      "dialog",
    );
  });

  it("opens the link filters sheet from the person filters trigger", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    await userEvent.click(screen.getByRole("button", { name: filtersCopy.trigger }));

    expect(await screen.findByRole("dialog", { name: filtersCopy.title })).toBeInTheDocument();
  });

  it("marks the person filters trigger expanded once its sheet opens", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });
    const trigger = screen.getByRole("button", { name: filtersCopy.trigger });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("points the person filters trigger at the sheet it opens", async () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });
    const trigger = screen.getByRole("button", { name: filtersCopy.trigger });

    await userEvent.click(trigger);

    const sheet = await screen.findByRole("dialog", { name: filtersCopy.title });
    expect(trigger).toHaveAttribute("aria-controls", sheet.id);
  });

  it("puts the filters trigger id on the person filters trigger so the focus can return there", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveAttribute(
      "id",
      FILTERS_TRIGGER_ID,
    );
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
  ])("leaves the help popover out of the $view view", ({ search }) => {
    stubScreenHeight(false);
    renderToolbar({ search });

    expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
  });

  it("leaves the map reset to the canvas controls even when the person map is changed", () => {
    stubScreenHeight(false);
    renderToolbar({
      search: { categories: "family", characterId: CHARACTER_ID, depth: "3", types: "friend_of" },
    });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.resetMap }),
    ).not.toBeInTheDocument();
  });

  it("offers the main and all lines switch on the person map", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    const lines = screen.getByRole("radiogroup", { name: copy.personLines.label });
    expect(within(lines).getByRole("radio", { name: copy.personLines.primary })).toBeChecked();
    expect(within(lines).getByRole("radio", { name: copy.personLines.all })).not.toBeChecked();
  });

  it("leaves the lines switch out of the person list", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID, personMode: "list" } });

    expect(screen.getByRole("radiogroup", { name: copy.personMode.label })).toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: copy.personLines.label }),
    ).not.toBeInTheDocument();
  });

  it("leaves the lines switch out of the toolbar at compact width", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID }, widthClass: "compact" });

    expect(
      screen.queryByRole("radiogroup", { name: copy.personLines.label }),
    ).not.toBeInTheDocument();
  });

  it("switches the person map to all lines from the toolbar", async () => {
    stubScreenHeight(false);
    const setPersonLines = vi.fn();
    renderToolbar({
      actions: { ...makeActions(), setPersonLines },
      search: { characterId: CHARACTER_ID },
    });

    await userEvent.click(screen.getByRole("radio", { name: copy.personLines.all }));

    expect(setPersonLines).toHaveBeenCalledExactlyOnceWith("all");
  });

  it("leaves the path search button out of the compact person map", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      search: { characterId: CHARACTER_ID },
      widthClass: "compact",
    });

    expect(screen.queryByRole("button", { name: copy.pathEntry })).not.toBeInTheDocument();
  });

  it("starts the path at the central character from the compact person menu", async () => {
    stubScreenHeight(false);
    const actions = makeActions();
    renderToolbar({
      actions,
      mapSearch: makeMapSearch(),
      search: { characterId: CHARACTER_ID },
      widthClass: "compact",
    });

    await userEvent.click(screen.getByRole("button", { name: copy.toolbar.more }));
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByRole("menuitem", { name: copy.pathEntry }));

    expect(actions.openPath).toHaveBeenCalledExactlyOnceWith({
      from: CHARACTER_ID,
      origin: "toolbar",
    });
  });

  it("marks the compact person menu trigger as where the path search opened from", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      search: { characterId: CHARACTER_ID },
      widthClass: "compact",
    });

    expect(screen.getByRole("button", { name: copy.toolbar.more })).toHaveAttribute(
      "data-graph-path-origin",
      "toolbar",
    );
  });

  it("keeps the depth and the filters on the compact person toolbar", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID }, widthClass: "compact" });

    expect(screen.getByRole("radiogroup", { name: copy.depth.label })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toBeInTheDocument();
  });

  it("gives the compact person depth the touch size", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID }, widthClass: "compact" });

    expect(screen.getByRole("radiogroup", { name: copy.depth.label })).toHaveAttribute(
      "data-size",
      "touch",
    );
  });

  it("gives the compact person filters trigger the touch size on a phone and the menu trigger the touch size", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      search: { characterId: CHARACTER_ID },
      widthClass: "compact",
    });

    expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveClass(
      "h-10",
      "max-sm:size-11",
    );
    expect(screen.getByRole("button", { name: copy.toolbar.more })).toHaveClass("size-11");
  });

  it("keeps the toolbar size for the person depth at wide width", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("radiogroup", { name: copy.depth.label })).toHaveAttribute(
      "data-size",
      "toolbar",
    );
  });

  it("leaves the map search out of the wide person list", () => {
    stubScreenHeight(false);
    renderToolbar({
      mapSearch: makeMapSearch(),
      search: { characterId: CHARACTER_ID, personMode: "list" },
    });

    expect(screen.getByRole("radiogroup", { name: copy.personMode.label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.mapSearch.trigger })).not.toBeInTheDocument();
  });

  it("leaves the map search out of the wide person map while there is nothing to search", () => {
    stubScreenHeight(false);
    renderToolbar({ search: { characterId: CHARACTER_ID } });

    expect(screen.getByRole("radiogroup", { name: copy.personLines.label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.mapSearch.trigger })).not.toBeInTheDocument();
  });
});
