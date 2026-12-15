import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphPersonMapSearchSource } from "./graph-person-map-search";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { GraphPersonToolbar } from "./graph-person-toolbar";

type ToolbarSetup = Partial<Omit<ComponentProps<typeof GraphPersonToolbar>, "params">> & {
  search?: Record<string, string>;
};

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

const SECTIONS = copy.toolbar.sections;

const LABELS = {
  depthTwo: translate("depth.short", { depth: 2 }),
  depthTwoHint: translate("depth.hint", { depth: "2" }),
  linesMenu: translate("personLines.trigger", { lines: copy.personLines.primary }),
} as const;

describe("GraphPersonToolbar sections", () => {
  it("puts the central character, the depth and the filters under the surroundings", () => {
    renderPersonToolbar();

    const surroundings = section(SECTIONS.surroundings);

    expect(
      within(surroundings).getByRole("combobox", { name: copy.picker.caption }),
    ).toBeInTheDocument();
    expect(
      within(surroundings).getByRole("radiogroup", { name: copy.depth.label }),
    ).toBeInTheDocument();
    expect(
      within(surroundings).getByRole("button", { name: messages.common.filters.trigger }),
    ).toBeInTheDocument();
  });

  it("puts the map search before the path search under the search", () => {
    renderPersonToolbar();

    const search = section(SECTIONS.search);
    const mapSearch = within(search).getByRole("button", { name: copy.mapSearch.trigger });
    const path = within(search).getByRole("button", { name: copy.pathEntry });

    expect(mapSearch.compareDocumentPosition(path)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("puts the lines before the map or list switch under the map view", () => {
    renderPersonToolbar();

    const view = section(SECTIONS.view);
    const lines = within(view).getByRole("radiogroup", { name: copy.personLines.label });
    const mode = within(view).getByRole("radiogroup", { name: copy.personMode.label });

    expect(lines.compareDocumentPosition(mode)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("puts the map view between the surroundings and the search at regular width", () => {
    renderPersonToolbar();

    const surroundings = section(SECTIONS.surroundings);
    const view = section(SECTIONS.view);
    const search = section(SECTIONS.search);

    expect(surroundings.compareDocumentPosition(view)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(view.compareDocumentPosition(search)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("puts the search between the surroundings and the map view at compact width", () => {
    renderPersonToolbar({ compact: true });

    const surroundings = section(SECTIONS.surroundings);
    const search = section(SECTIONS.search);
    const view = section(SECTIONS.view);

    expect(surroundings.compareDocumentPosition(search)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(search.compareDocumentPosition(view)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it.each([SECTIONS.surroundings, SECTIONS.search, SECTIONS.view])(
    "keeps the %s section named at compact width",
    (name) => {
      renderPersonToolbar({ compact: true });

      expect(screen.getByRole("group", { name })).toBeInTheDocument();
    },
  );
});

describe("GraphPersonToolbar at compact width", () => {
  it("opens the map search dialog straight from the search field", async () => {
    renderPersonToolbar({ compact: true });

    await userEvent.click(
      within(section(SECTIONS.search)).getByRole("button", { name: copy.mapSearch.trigger }),
    );

    const dialog = await screen.findByRole("dialog", { name: copy.mapSearch.title });
    expect(within(dialog).getByRole("option", { name: /Geralt/ })).toBeInTheDocument();
  });

  it("offers only the path search in the more menu", async () => {
    renderPersonToolbar({ compact: true });

    await userEvent.click(screen.getByRole("button", { name: copy.toolbar.more }));
    const menu = await screen.findByRole("menu");

    expect(within(menu).getAllByRole("menuitem")).toHaveLength(1);
    expect(within(menu).getByRole("menuitem", { name: copy.pathEntry })).toBeInTheDocument();
  });

  it("swaps the more menu for a path search button in the list", () => {
    renderPersonToolbar({ compact: true, search: { personMode: "list" } });

    expect(
      within(section(SECTIONS.search)).getByRole("button", { name: copy.pathEntry }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.toolbar.more })).not.toBeInTheDocument();
  });

  it("keeps the lines menu beside the map or list switch on the map", () => {
    renderPersonToolbar({ compact: true });

    const view = section(SECTIONS.view);

    expect(
      within(view).getByRole("radiogroup", { name: copy.personMode.label }),
    ).toBeInTheDocument();
    expect(within(view).getByRole("button", { name: LABELS.linesMenu })).toBeInTheDocument();
  });

  it("leaves the lines menu out of the list", () => {
    renderPersonToolbar({ compact: true, search: { personMode: "list" } });

    expect(screen.getByRole("radiogroup", { name: copy.personMode.label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LABELS.linesMenu })).not.toBeInTheDocument();
  });
});

describe("GraphPersonToolbar depth", () => {
  it("explains a depth in a tooltip on hover", async () => {
    renderPersonToolbar();

    await userEvent.hover(screen.getByRole("radio", { name: LABELS.depthTwo }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(LABELS.depthTwoHint);
  });

  it("describes a depth by its hint", () => {
    renderPersonToolbar();

    expect(screen.getByRole("radio", { name: LABELS.depthTwo })).toHaveAccessibleDescription(
      LABELS.depthTwoHint,
    );
  });
});

describe("GraphPersonToolbar central character", () => {
  it("captions the chosen character as the map center", () => {
    renderPersonToolbar();

    const picker = screen.getByRole("combobox", { name: copy.picker.caption });

    expect(within(picker).getByText(copy.picker.caption)).toBeInTheDocument();
    expect(within(picker).getByText(ROOT_PARTICIPANT.name)).toBeInTheDocument();
  });

  it("names the clear button after the map center", () => {
    renderPersonToolbar();

    expect(screen.getByRole("button", { name: copy.picker.clearCenter })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.picker.clear })).not.toBeInTheDocument();
  });

  it("explains the clear button in a tooltip on hover", async () => {
    renderPersonToolbar();

    await userEvent.hover(screen.getByRole("button", { name: copy.picker.clearCenter }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(copy.picker.clearCenter);
  });
});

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

function makeMapSearch(): GraphPersonMapSearchSource {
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

function renderPersonToolbar({
  actions = makeActions(),
  compact = false,
  mapSearch = makeMapSearch(),
  rootParticipant = ROOT_PARTICIPANT,
  search = {},
}: ToolbarSetup = {}) {
  const params = loadGraphWorkspaceParams(
    new URLSearchParams({ characterId: CHARACTER_ID, ...search }),
  );
  return renderWithProviders(
    <GraphPersonToolbar
      actions={actions}
      bookId={BOOK_ID}
      compact={compact}
      filtersTriggerId={FILTERS_TRIGGER_ID}
      mapSearch={mapSearch}
      params={params}
      rootParticipant={rootParticipant}
    />,
  );
}

function section(name: string) {
  return screen.getByRole("group", { name });
}
