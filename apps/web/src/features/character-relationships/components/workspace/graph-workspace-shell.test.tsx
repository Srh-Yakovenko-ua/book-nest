import type {
  BookDetailsView,
  BookFamilyTreeView,
  CharacterGraphClusterView,
  CharacterRelationshipPathView,
  FamilyTreeGraphView,
  Nullable,
} from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import {
  makeBookCharacterSummary,
  makeCharacterDetails,
  makeCharacterSummary,
} from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphNetworkConnectionsList } from "./graph-connections-list";
import type { GraphPersonCanvasFocus } from "./graph-person-scene-context";
import type { GraphSceneValue } from "./graph-scene-context";

import { relationshipKeys } from "../../api/relationship-keys";
import {
  makeCharacterPage,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphWorkspaceShell } from "./graph-workspace-shell";

const urlState = vi.hoisted(() => {
  const updates: UrlUpdateEvent[] = [];
  return { search: new URLSearchParams(), updates };
});

vi.mock("next/navigation", () => ({ useSearchParams: () => urlState.search }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const canvasClasses = vi.hoisted(() => ({ node: "react-flow__node" }));

const canvasMounts = vi.hoisted(() => ({ count: 0 }));

const canvasNodes = vi.hoisted(() => ({ characters: "Characters on the canvas" }));

const canvasPane = vi.hoisted(() => ({ label: "Empty canvas" }));

const canvasPointer = vi.hoisted(() => ({ hover: "Pointer over", leave: "Pointer off the map" }));

vi.mock("./graph-workspace-canvas-lazy", async () => {
  const { useEffect, useRef, useState } = await import("react");
  const { default: catalog } = await import("@/messages/uk.json");
  const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } =
    await import("@/components/ui/dropdown-menu");
  const { GraphConnectionsListDialog } = await import("./graph-connections-list");
  const { useNetworkBucketLabel } = await import("./use-network-bucket-label");
  const canvasCopy = catalog.relationships.workspace.canvas;
  const networkControlsCopy = catalog.relationships.workspace.network.controls;

  function MountCountingCanvas({
    controls,
    network,
    onPaneClick,
    person,
    value,
  }: {
    controls: { immersive: boolean; onToggleImmersive: () => void };
    network?: {
      connectionsList: Nullable<GraphNetworkConnectionsList>;
      onResetMap: Nullable<() => void>;
      statusId: string;
    };
    onPaneClick: () => void;
    person: Nullable<{
      focus: Pick<GraphPersonCanvasFocus, "onFocusChange">;
      onResetMap: Nullable<() => void>;
    }>;
    value: GraphSceneValue;
  }) {
    const toBucketLabel = useNetworkBucketLabel();
    const [isListOpen, setListOpen] = useState(false);
    const listTrigger = useRef<HTMLButtonElement>(null);
    const connectionsList = network?.connectionsList ?? null;
    const resetMap = network?.onResetMap ?? person?.onResetMap ?? null;
    const onFocusChange = person?.focus.onFocusChange ?? null;

    useEffect(() => {
      canvasMounts.count += 1;
    }, []);

    return (
      <>
        <button onClick={controls.onToggleImmersive} type="button">
          {controls.immersive ? canvasCopy.exitFullscreen : canvasCopy.enterFullscreen}
        </button>
        <button onClick={onPaneClick} type="button">
          {canvasPane.label}
        </button>
        {resetMap === null ? null : (
          <button onClick={resetMap} type="button">
            {networkControlsCopy.resetMap}
          </button>
        )}
        {network === undefined || connectionsList === null ? null : (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label={canvasCopy.more} ref={listTrigger} type="button" />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setListOpen(true)}>
                  {networkControlsCopy.openList}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <GraphConnectionsListDialog
              fallbackFocusId={network.statusId}
              list={connectionsList}
              onOpenChange={setListOpen}
              open={isListOpen}
              returnFocus={listTrigger}
            />
          </>
        )}
        <ul aria-label={canvasNodes.characters}>
          {[...value.characters.values()].map(({ node }) => (
            <li className={canvasClasses.node} data-id={node.id} key={node.id}>
              <button onClick={() => value.onCharacterOpen(node.id)} type="button">
                {node.displayName}
              </button>
              {onFocusChange === null ? null : (
                <button
                  onClick={() =>
                    onFocusChange({ focus: { id: node.id, kind: "character" }, kind: "pointer" })
                  }
                  type="button"
                >
                  {`${canvasPointer.hover} ${node.displayName}`}
                </button>
              )}
            </li>
          ))}
        </ul>
        {onFocusChange === null ? null : (
          <button onClick={() => onFocusChange({ focus: null, kind: "pointer" })} type="button">
            {canvasPointer.leave}
          </button>
        )}
        <ul>
          {[...value.clusters.values()].map(({ bucket }) => (
            <li className={canvasClasses.node} data-id={bucket.id} key={bucket.id}>
              <button onClick={() => value.onClusterOpen(bucket.id)} type="button">
                {toBucketLabel(bucket.label)}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return { GraphWorkspaceCanvasLazy: MountCountingCanvas };
});

type GraphRoutes = {
  genealogy: () => Promise<Response>;
  graph: (url: URL) => Promise<Response>;
  path: () => Promise<Response>;
};

type WorkspaceSetup = {
  book?: BookDetailsView;
  resetUrlUpdateQueueOnMount?: boolean;
  search?: string;
};

const copy = messages.relationships.workspace;

const filtersCopy = messages.common.filters;

const SETTLED_BOOK_REFRESH = {
  isLoadingError: false,
  isRefetchError: false,
  isRefetching: false,
  refetch: () => Promise.resolve(),
} as const;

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

const { book: BOOK, ciri: CIRI, geralt: GERALT, yennefer: YENNEFER } = RELATIONSHIP_FIXTURE;

const GROUPS = {
  lastGuild: "Guild 25",
  lodge: "Ложа чародійок",
  witchers: "Школа Вовка",
} as const;

const JASKIER = { id: "d4d4d4d4-0000-4000-8000-000000000005", name: "Любисток" } as const;

const CAST = [GERALT, CIRI, YENNEFER, JASKIER];

const IDS = {
  bookCharacter: "f1f1f1f1-0000-4000-8000-000000000031",
  ciriJaskier: "a6a6a6a6-0000-4000-8000-000000000016",
  geraltCiri: "a1a1a1a1-0000-4000-8000-000000000011",
  geraltJaskier: "a2a2a2a2-0000-4000-8000-000000000012",
  geraltYennefer: "a3a3a3a3-0000-4000-8000-000000000013",
  geraltYenneferMarriage: "a5a5a5a5-0000-4000-8000-000000000015",
  lodge: "b1b1b1b1-0000-4000-8000-000000000021",
  missingGroup: "b3b3b3b3-0000-4000-8000-000000000023",
  witchers: "b2b2b2b2-0000-4000-8000-000000000022",
  yenneferCiri: "a4a4a4a4-0000-4000-8000-000000000014",
} as const;

const API = {
  character: (characterId: string) => `/api/books/${BOOK.id}/characters/${characterId}`,
  familyTree: `/api/books/${BOOK.id}/character-graph/family-tree`,
  graph: `/api/books/${BOOK.id}/character-graph`,
  layout: "/api/character-graph-layouts",
  path: "/api/character-relationships/path",
  relationship: (relationshipId: string) => `/api/character-relationships/${relationshipId}`,
  roster: `/api/books/${BOOK.id}/characters`,
  summary: `/api/books/${BOOK.id}/character-summary`,
} as const;

const SEARCH = {
  filters: "?categories=social&types=friend_of",
  genealogy: "?view=tree&treeScope=full",
  genealogyCentered: `?view=tree&treeScope=full&characterId=${CIRI.id}`,
  genealogyTuned: `?view=tree&treeScope=full&characterId=${GERALT.id}&treeUp=1&treeDown=3&treeLinks=siblings,guardians,distant`,
  network: "?view=network",
  networkAfterGenealogy: "?view=network&treeScope=full",
  networkFamily: "?view=network&categories=family",
  networkFamilyMajor: "?view=network&categories=family&networkRoles=major",
  networkImportanceFamily: "?view=network&networkGroup=importance&categories=family",
  networkLegacyGroupFocus: `?view=network&networkGroup=group&networkFocus=${IDS.witchers}`,
  networkLodgeFamily: `?view=network&categories=family&networkFocus=${IDS.lodge}`,
  networkMissingFocus: `?view=network&networkFocus=${IDS.missingGroup}`,
  networkWitchers: `?view=network&networkGroups=${IDS.witchers}`,
  networkWitchersMajor: `?view=network&networkGroups=${IDS.witchers}&networkRoles=major`,
  path: `?path=1&from=${GERALT.id}&to=${CIRI.id}`,
  pathNetwork: `?path=1&from=${GERALT.id}&to=${CIRI.id}&view=network`,
  pathStart: "?path=1",
  pathTree: `?path=1&from=${GERALT.id}&to=${CIRI.id}&view=tree&characterId=${YENNEFER.id}`,
  person: `?characterId=${GERALT.id}`,
  personBranch: `?characterId=${GERALT.id}&depth=3`,
  personDeep: `?characterId=${GERALT.id}&depth=3&types=partner_of`,
  personFiltered: `?characterId=${GERALT.id}&depth=2&categories=romantic&types=partner_of`,
  personFriends: `?characterId=${GERALT.id}&types=friend_of`,
  personLinesAll: `?characterId=${GERALT.id}&lines=all`,
  personList: `?characterId=${GERALT.id}&personMode=list`,
  personPartners: `?characterId=${GERALT.id}&types=partner_of`,
  personSocial: `?characterId=${GERALT.id}&categories=social`,
  personSocialFriends: `?characterId=${GERALT.id}&categories=social&types=friend_of`,
  tree: `?view=tree&characterId=${CIRI.id}&categories=social`,
  treeDeep: `?view=tree&characterId=${CIRI.id}&treeUp=3&treeDown=3`,
  treeMarriagesOnly: `?view=tree&characterId=${CIRI.id}&treeLinks=marriages`,
  treeNoLinks: `?view=tree&characterId=${CIRI.id}&categories=social&treeLinks=none`,
  treeStart: "?view=tree",
  treeTuned: `?view=tree&characterId=${GERALT.id}&treeUp=1&treeDown=3&treeLinks=siblings,guardians,distant`,
} as const;

const PAGE = { current: 120, next: 200 } as const;

const EXPECTED_TEXT = {
  filteredEmptyAnnouncement: `${copy.network.states.filtered.title} ${copy.network.states.filtered.description}`,
  genealogyCounter: translate("counters.genealogy", { generations: 2, nodes: 2 }),
  genealogyHelpHeadings: [
    copy.help.genealogy.steps.modes.title,
    copy.help.genealogy.steps.search.title,
    copy.help.genealogy.steps.highlight.title,
    copy.help.genealogy.steps.collapse.title,
    copy.help.genealogy.steps.lines.title,
    copy.help.panel.legend.title,
  ],
  groupsCounter: translate("counters.networkOverview", { characters: 3, groups: 2, pairs: 2 }),
  networkHelpSteps: [
    copy.networkControls.help.steps.groups.title,
    copy.networkControls.help.steps.links.title,
    copy.networkControls.help.steps.explore.title,
    copy.networkControls.help.steps.groupMap.title,
    copy.networkControls.help.steps.search.title,
    copy.networkControls.help.steps.filters.title,
    copy.networkControls.help.steps.zoom.title,
  ],
  networkStats: [
    `${copy.network.stats.characters}3`,
    `${copy.network.stats.groups}2`,
    `${copy.network.stats.pairs}2`,
  ],
  peopleCounter: "На карті: 3 персонажі · 2 пари · 2 зв’язки",
  summaryHeading: "2 персонажі у книзі",
  treeCounter: translate("counters.tree", { nodes: 2, pairs: 1, relationships: 1 }),
  treeHelpHeadings: [
    copy.help.tree.steps.generations.title,
    copy.help.tree.steps.scope.title,
    copy.help.tree.steps.links.title,
    copy.help.tree.steps.explore.title,
    copy.help.tree.steps.lines.title,
    copy.help.panel.legend.title,
  ],
  treeStats: [
    `${copy.tree.stats.characters}2`,
    `${copy.tree.stats.pairs}1`,
    `${copy.tree.stats.relationships}1`,
  ],
  witchersCounter: translate("counters.networkFocus", {
    group: GROUPS.witchers,
    members: 2,
    neighborGroups: 1,
  }),
  witchersFamilyCounter: translate("counters.networkFocus", {
    group: GROUPS.witchers,
    members: 2,
    neighborGroups: 0,
  }),
} as const;

const LABELS = {
  ciriYenneferPair: copy.personList.pair
    .replace("{first}", CIRI.name)
    .replace("{second}", YENNEFER.name),
  exploreWitchers: translate("networkPanel.aggregate.goToGroup", {
    group: GROUPS.witchers,
    kind: "group",
  }),
  familyChip: translateFilters("removeFilter", { label: messages.relationships.categories.family }),
  filtersTrigger: new RegExp(`^${filtersCopy.trigger}`),
  friendChip: translateFilters("removeFilter", { label: messages.relationships.types.friend_of }),
  generationsTrigger: translate("generations.triggerName", {
    value: translate("generations.value", { down: 2, up: 2 }),
  }),
  geraltCiriPanel: copy.panel.connection.title
    .replace("{source}", GERALT.name)
    .replace("{target}", CIRI.name),
  geraltFiltered: copy.tree.hiddenSelection.filtered.replace("{name}", GERALT.name),
  linesMenuAll: translate("personLines.trigger", { lines: copy.personLines.all }),
  linesMenuPrimary: translate("personLines.trigger", { lines: copy.personLines.primary }),
  lodgeWitchersLink: translate("network.list.aggregate", {
    pairs: 1,
    relations: 2,
    source: GROUPS.lodge,
    target: GROUPS.witchers,
  }),
  lodgeWitchersPairs: translate.markup("networkPanel.aggregate.pairCount", {
    accent: (chunks: string) => chunks,
    count: 1,
    formatted: "1",
  }),
  lodgeWitchersPanel: translate("networkPanel.aggregate.title", {
    source: GROUPS.lodge,
    target: GROUPS.witchers,
  }),
  networkLinks: translate("list.title", { count: 1 }),
  openCiriYennefer: copy.personList.open
    .replace(
      "{names}",
      copy.personList.pair.replace("{first}", CIRI.name).replace("{second}", YENNEFER.name),
    )
    .replace("{label}", copy.tree.lineageKinds.adoptive),
  openGeraltCiri: copy.personList.openDirected
    .replace(
      "{names}",
      copy.personList.pair.replace("{first}", GERALT.name).replace("{second}", CIRI.name),
    )
    .replace("{label}", messages.relationships.types.guardian_of)
    .replace(
      "{direction}",
      copy.panel.person.direction.directed
        .replace("{source}", GERALT.name)
        .replace("{target}", CIRI.name),
    ),
  resetLodge: translate("network.notices.resetBlockedLabel", {
    action: translate("network.notices.resetBlocked", { count: 1 }),
    filters: copy.network.notices.blockedFilters.groups,
    name: GROUPS.lodge,
    target: "group",
  }),
  resetYennefer: translate("network.notices.resetBlockedLabel", {
    action: translate("network.notices.resetBlocked", { count: 1 }),
    filters: copy.network.notices.blockedFilters.relationships,
    name: YENNEFER.name,
    target: "character",
  }),
  socialChip: translateFilters("removeFilter", { label: messages.relationships.categories.social }),
  treeDistantChip: translateFilters("removeFilter", {
    label: translate("treeOptions.chips.hidden", { label: copy.treeOptions.distant }),
  }),
  treeGuardiansChip: translateFilters("removeFilter", {
    label: translate("treeOptions.chips.hidden", { label: copy.treeOptions.guardians }),
  }),
  treeSiblingsChip: translateFilters("removeFilter", {
    label: translate("treeOptions.chips.hidden", { label: copy.treeOptions.siblings }),
  }),
  witchersChip: translateFilters("removeFilter", { label: GROUPS.witchers }),
  witchersLinksTab: translate("networkGroup.tabs.links", { count: 1 }),
  witchersMembersTab: translate("networkGroup.tabs.members", { count: 2 }),
  yenneferFilteredOut: translate("network.notices.blocked", {
    filters: copy.network.notices.blockedFilters.relationships,
    name: YENNEFER.name,
    target: "character",
  }),
  yenneferRelative: copy.genealogy.panel.openRelative
    .replace("{name}", YENNEFER.name)
    .replace("{role}", "")
    .trimEnd(),
} as const;

const FILTER_OPTIONS = {
  family: {
    field: copy.filters.panel.categories,
    option: messages.relationships.categories.family,
  },
  partners: { field: copy.filters.panel.types, option: messages.relationships.types.partner_of },
  romantic: {
    field: copy.filters.panel.categories,
    option: messages.relationships.categories.romantic,
  },
} as const;

const NETWORK_PANELS = {
  help: {
    close: copy.networkControls.help.close,
    title: copy.networkControls.help.title,
    trigger: copy.help.trigger,
  },
} as const;

const CONTAINER_WIDTH = { medium: 900, phone: 375, wide: 1280 } as const;

const ANNOUNCED_ONLY = { ignore: "[aria-hidden='true'], script, style" } as const;

const EDGES = {
  ciriJaskier: makeRelationshipGraphEdge({
    id: IDS.ciriJaskier,
    source: CIRI.id,
    target: JASKIER.id,
    type: "guardian_of",
  }),
  geraltCiri: makeRelationshipGraphEdge({ id: IDS.geraltCiri, type: "guardian_of" }),
  geraltJaskier: makeRelationshipGraphEdge({
    category: "social",
    directionality: "symmetric",
    id: IDS.geraltJaskier,
    target: JASKIER.id,
    type: "friend_of",
  }),
  geraltYennefer: makeRelationshipGraphEdge({
    category: "romantic",
    directionality: "symmetric",
    id: IDS.geraltYennefer,
    target: YENNEFER.id,
    type: "partner_of",
  }),
  geraltYenneferMarriage: makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: IDS.geraltYenneferMarriage,
    target: YENNEFER.id,
    type: "spouse_of",
  }),
  yenneferCiri: makeRelationshipGraphEdge({
    id: IDS.yenneferCiri,
    source: YENNEFER.id,
    target: CIRI.id,
    type: "adoptive_parent_of",
  }),
};

const CLUSTERS = {
  lodge: {
    groupType: "organization",
    id: IDS.lodge,
    kind: "group",
    name: GROUPS.lodge,
    size: 1,
  },
  witchers: {
    groupType: "order",
    id: IDS.witchers,
    kind: "group",
    name: GROUPS.witchers,
    size: 2,
  },
} satisfies Record<string, CharacterGraphClusterView>;

const NETWORK_NODES = {
  ciri: makeRelationshipGraphNode({ ...CIRI, clusterId: IDS.witchers }),
  geralt: makeRelationshipGraphNode({ ...GERALT, clusterId: IDS.witchers }),
  yennefer: makeRelationshipGraphNode({ ...YENNEFER, clusterId: IDS.lodge }),
};

const GUILDS = Array.from({ length: 25 }, (_, order) => {
  const number = String(order + 1).padStart(2, "0");
  return {
    clusterId: `e5e5e5e5-0000-4000-8000-0000000001${number}`,
    id: `e6e6e6e6-0000-4000-8000-0000000001${number}`,
    member: `Master ${number}`,
    name: `Guild ${number}`,
  };
});

const GRAPHS = {
  network: makeRelationshipGraph({
    clusterBy: "group",
    clusters: [CLUSTERS.witchers, CLUSTERS.lodge],
    edges: [EDGES.geraltCiri, EDGES.geraltYennefer],
    nodes: [NETWORK_NODES.geralt, NETWORK_NODES.ciri, NETWORK_NODES.yennefer],
  }),
  networkEmpty: makeRelationshipGraph({ clusterBy: "group", clusters: [], edges: [], nodes: [] }),
  networkFamily: makeRelationshipGraph({
    clusterBy: "group",
    clusters: [CLUSTERS.witchers],
    edges: [EDGES.geraltCiri],
    nodes: [NETWORK_NODES.geralt, NETWORK_NODES.ciri],
  }),
  networkGuilds: makeRelationshipGraph({
    clusterBy: "group",
    clusters: GUILDS.map((guild): CharacterGraphClusterView => ({
      groupType: "organization",
      id: guild.clusterId,
      kind: "group",
      name: guild.name,
      size: 1,
    })),
    edges: [],
    nodes: GUILDS.map((guild) =>
      makeRelationshipGraphNode({ clusterId: guild.clusterId, id: guild.id, name: guild.member }),
    ),
  }),
  networkLinked: makeRelationshipGraph({
    clusterBy: "group",
    clusters: [CLUSTERS.witchers, CLUSTERS.lodge],
    edges: [EDGES.geraltCiri, EDGES.geraltYennefer, EDGES.geraltYenneferMarriage],
    nodes: [NETWORK_NODES.geralt, NETWORK_NODES.ciri, NETWORK_NODES.yennefer],
  }),
  networkPartial: makeRelationshipGraph({
    clusterBy: "group",
    clusters: [CLUSTERS.witchers, CLUSTERS.lodge],
    edges: [EDGES.geraltCiri, EDGES.geraltYennefer],
    hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
    nodes: [NETWORK_NODES.geralt, NETWORK_NODES.ciri, NETWORK_NODES.yennefer],
  }),
  nextPage: makeRelationshipGraph({
    edges: [EDGES.geraltJaskier],
    nodes: [GERALT, JASKIER].map((character) => makeRelationshipGraphNode(character)),
  }),
  person: makeRelationshipGraph({
    edges: [EDGES.geraltCiri, EDGES.geraltYennefer],
    nodes: [GERALT, CIRI, YENNEFER, JASKIER].map((character) =>
      makeRelationshipGraphNode(character),
    ),
  }),
  personAlone: makeRelationshipGraph({ edges: [], nodes: [makeRelationshipGraphNode(GERALT)] }),
  personBranch: makeRelationshipGraph({
    edges: [EDGES.geraltCiri, EDGES.ciriJaskier, EDGES.geraltYennefer],
    nodes: CAST.map((character) => makeRelationshipGraphNode(character)),
  }),
  personBranchFamily: makeRelationshipGraph({
    edges: [EDGES.geraltCiri, EDGES.ciriJaskier],
    nodes: [GERALT, CIRI, JASKIER].map((character) => makeRelationshipGraphNode(character)),
  }),
  personRomantic: makeRelationshipGraph({
    edges: [EDGES.geraltYennefer],
    nodes: [GERALT, YENNEFER].map((character) => makeRelationshipGraphNode(character)),
  }),
};

const FAMILY_TREE: FamilyTreeGraphView = {
  ancestors: 2,
  descendants: 2,
  diagnostics: [],
  edges: [EDGES.yenneferCiri],
  focusCharacterId: CIRI.id,
  graphVersion: "tree-v1",
  hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
  lineage: [
    { childId: CIRI.id, kind: "adoptive", parentId: YENNEFER.id, relationshipId: IDS.yenneferCiri },
  ],
  nodes: [CIRI, YENNEFER].map((character) => makeRelationshipGraphNode(character)),
  projection: "family_tree",
  updatedAt: null,
};

const FAMILY_TREE_WITH_SPOUSE: FamilyTreeGraphView = {
  ...FAMILY_TREE,
  edges: [EDGES.yenneferCiri, EDGES.geraltYenneferMarriage],
  nodes: [CIRI, YENNEFER, GERALT].map((character) => makeRelationshipGraphNode(character)),
};

const GENEALOGY: BookFamilyTreeView = {
  diagnostics: [],
  edges: FAMILY_TREE.edges,
  graphVersion: "genealogy-v1",
  hiddenContent: FAMILY_TREE.hiddenContent,
  houses: [],
  lineage: FAMILY_TREE.lineage,
  nodes: FAMILY_TREE.nodes,
  scope: "book",
  updatedAt: null,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

abstract class FixedWidthResizeObserver implements ResizeObserver {
  protected abstract readonly width: number;
  private readonly callback: ResizeObserverCallback;
  private readonly observed = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  disconnect() {
    this.observed.clear();
  }

  observe(target: Element) {
    this.observed.add(target);
    Object.defineProperty(target, "clientWidth", { configurable: true, value: this.width });
    this.callback([], this);
  }

  unobserve(target: Element) {
    this.observed.delete(target);
  }
}

class MediumWidthResizeObserver extends FixedWidthResizeObserver {
  protected readonly width = CONTAINER_WIDTH.medium;
}

class PhoneWidthResizeObserver extends FixedWidthResizeObserver {
  protected readonly width = CONTAINER_WIDTH.phone;
}

class WideWidthResizeObserver extends FixedWidthResizeObserver {
  protected readonly width = CONTAINER_WIDTH.wide;
}

function canvasCharacters(): HTMLElement {
  return screen.getByRole("list", { name: canvasNodes.characters });
}

async function checkFilter(
  panel: HTMLElement,
  { field, option }: { field: string; option: string },
) {
  await userEvent.click(within(panel).getByRole("button", { name: field }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

async function chooseGeraltFromStartField() {
  const geralt = { name: (accessibleName: string) => accessibleName.endsWith(GERALT.name) };
  await userEvent.click(await screen.findByRole("combobox", { name: copy.picker.label }));
  await waitFor(() =>
    expect(
      screen.getByRole("combobox", { name: messages.relationships.editor.picker.search }),
    ).toHaveFocus(),
  );
  await screen.findByRole("option", geralt);
  await userEvent.keyboard("{Home}");
  await screen.findByRole("option", { ...geralt, selected: true });
  await userEvent.keyboard("{Enter}");
}

async function collapseCiriBranch() {
  await screen.findByRole("button", { name: JASKIER.name });
  await userEvent.click(screen.getByRole("button", { name: CIRI.name }));
  const details = await screen.findByRole("complementary", { name: CIRI.name });
  await userEvent.click(
    within(details).getByRole("button", { name: copy.panel.character.collapse }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: JASKIER.name })).not.toBeInTheDocument(),
  );
  await userEvent.click(within(details).getByRole("button", { name: copy.panel.close }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary", { name: CIRI.name })).not.toBeInTheDocument(),
  );
}

function endingWith(text: string): (accessibleName: string) => boolean {
  return (accessibleName) => accessibleName.endsWith(text);
}

function getRequests(pathname: string): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? "GET") === "GET")
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname);
}

function goToHistoryEntry(
  view: Pick<ReturnType<typeof renderWorkspace>, "rerender">,
  search: URLSearchParams,
) {
  urlState.search = search;
  view.rerender(workspace({ search: search.toString() }));
}

function holdResponse() {
  let release: (body: unknown) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = (body) => resolve(toResponse(body));
  });
  return { promise, release: (body: unknown) => release(body) };
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(toResponse(body, status));
}

function legendEntries(): Nullable<string>[] {
  return within(screen.getByRole("list", { name: copy.legend.title }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

function networkByFilters(url: URL): Promise<Response> {
  return json(url.searchParams.has("categories") ? GRAPHS.networkFamily : GRAPHS.network);
}

function networkEmptiedByFilters(url: URL): Promise<Response> {
  return json(url.searchParams.has("categories") ? GRAPHS.networkEmpty : GRAPHS.network);
}

async function openFiltersPanel(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: LABELS.filtersTrigger }));
  return screen.findByRole("dialog", { name: filtersCopy.title });
}

async function openGeraltOnGroupMap(): Promise<HTMLElement> {
  await openGroup(GROUPS.witchers);
  await userEvent.click(within(canvasCharacters()).getByRole("button", { name: GERALT.name }));
  return screen.findByRole("complementary", { name: GERALT.name });
}

async function openGroup(name: string): Promise<HTMLElement> {
  const details = await openGroupDetails(name);
  await userEvent.click(within(details).getByRole("button", { name: copy.networkGroup.openMap }));
  return screen.findByRole("navigation", { name: copy.network.focus.breadcrumb });
}

async function openGroupDetails(name: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("complementary", { name });
}

async function openGroupLink(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: copy.canvas.more }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: copy.network.controls.openList }),
  );
  const list = await screen.findByRole("dialog", { name: LABELS.networkLinks });
  await userEvent.click(within(list).getByRole("button", { name: LABELS.lodgeWitchersLink }));
  return screen.findByRole("complementary", { name: LABELS.lodgeWitchersPanel });
}

async function openHelpDialog(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: copy.help.trigger }));
  return screen.findByRole("dialog", { name: copy.help.title });
}

async function openHelpPanel(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: copy.help.trigger }));
  return screen.findByRole("complementary", { name: copy.help.title });
}

async function openNetworkPanel({
  title,
  trigger,
}: {
  title: string;
  trigger: string;
}): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: trigger }));
  return screen.findByRole("complementary", { name: title });
}

async function openPathFromGeraltDetails(): Promise<HTMLElement> {
  const details = await openGeraltOnGroupMap();
  await userEvent.click(
    within(details).getByRole("button", { name: copy.networkPanel.character.actions.path }),
  );
  return screen.findByRole("heading", { level: 1, name: copy.path.title });
}

async function openTreeOptions(changed: number): Promise<HTMLElement> {
  await userEvent.click(treeOptionsTrigger(changed));
  return screen.findByRole("dialog", { name: filtersCopy.title });
}

function pathView(
  overrides: Partial<CharacterRelationshipPathView> = {},
): CharacterRelationshipPathView {
  return { edges: [], found: false, fromId: GERALT.id, nodes: [], toId: CIRI.id, ...overrides };
}

function personBranchByFilters(url: URL): Promise<Response> {
  return json(url.searchParams.has("categories") ? GRAPHS.personBranchFamily : GRAPHS.personBranch);
}

async function pickFilteredOutCharacter(name: string) {
  await pickSearchResult({ name, section: copy.networkSearch.blocked });
}

async function pickSearchResult({ name, section }: { name: string; section: string }) {
  await userEvent.type(
    await screen.findByRole("combobox", { name: copy.networkSearch.label }),
    name,
  );
  const results = await screen.findByRole("group", { name: section });
  await userEvent.click(within(results).getByRole("option", { name: startingWith(name) }));
}

function readingBook(currentPage: number): BookDetailsView {
  return makeBookDetailsView({
    id: BOOK.id,
    readingProgress: {
      abandonedAt: null,
      currentPage,
      finishedAt: null,
      impression: null,
      lastProgressUpdateAt: null,
      note: null,
      pausedAt: null,
      rating: null,
      startedAt: null,
    },
    readingStatus: "reading",
    title: BOOK.title,
  });
}

function recordUrlUpdate(event: UrlUpdateEvent) {
  urlState.search = event.searchParams;
  urlState.updates.push(event);
}

function renderWorkspace(setup: WorkspaceSetup = {}) {
  urlState.search = new URLSearchParams(setup.search);
  return renderWithProviders(workspace(setup));
}

function requestedPathnames(): string[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input), "http://localhost").pathname);
}

function requestParams(pathname: string): Record<string, string>[] {
  return getRequests(pathname).map((url) => Object.fromEntries(url.searchParams));
}

function respond({
  init,
  input,
  routes,
}: {
  init?: RequestInit;
  input: RequestInfo | URL;
  routes: GraphRoutes;
}): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const route = `${init?.method ?? "GET"} ${url.pathname}`;
  const character = CAST.find((entry) => route === `GET ${API.character(entry.id)}`);
  if (character !== undefined) {
    return json(makeCharacterDetails({ id: character.id, name: character.name }));
  }
  switch (route) {
    case `GET ${API.familyTree}`:
      return routes.genealogy();
    case `GET ${API.graph}`:
      return routes.graph(url);
    case `GET ${API.layout}`:
      return json({ message: "Layout not found" }, 404);
    case `GET ${API.path}`:
      return routes.path();
    case `GET ${API.relationship(IDS.geraltCiri)}`:
      return json(
        makeRelationshipDetails({ relationship: makeRelationshipEdge({ id: IDS.geraltCiri }) }),
      );
    case `GET ${API.roster}`:
      return json(makeCharacterPage(CAST.map((member) => makeRosterCharacter(member))));
    case `GET ${API.summary}`:
      return json(
        makeBookCharacterSummary({
          bookId: BOOK.id,
          top: [
            makeCharacterSummary({
              characterId: GERALT.id,
              id: IDS.bookCharacter,
              name: GERALT.name,
            }),
          ],
          totalVisibleCharacters: 2,
        }),
      );
    default:
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

async function roundTripPathFromDetails(name: string) {
  await userEvent.click(await screen.findByRole("button", { name }));
  const details = await screen.findByRole("complementary", { name });
  await userEvent.click(
    within(details).getByRole("button", { name: copy.panel.person.route.openPathSearch }),
  );
  await userEvent.click(await screen.findByRole("button", { name: copy.path.back }));
}

function serve(overrides: Partial<GraphRoutes> = {}) {
  const routes: GraphRoutes = {
    genealogy: () => Promise.reject(new Error(`unexpected fetch: GET ${API.familyTree}`)),
    graph: () => json(GRAPHS.person),
    path: () => json(pathView({ searchLimited: false })),
    ...overrides,
  };
  fetchMock.mockImplementation((input, init) => respond({ init, input, routes }));
}

function startingWith(text: string): (accessibleName: string) => boolean {
  return (accessibleName) => accessibleName.startsWith(text);
}

function stubTallScreen() {
  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: vi.fn(),
    matches: false,
    media,
    removeEventListener: vi.fn(),
  }));
}

function toResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function treeOptionsTrigger(changed: number): HTMLElement {
  return screen.getByRole("button", {
    name:
      changed === 0 ? filtersCopy.trigger : translateFilters("triggerCount", { count: changed }),
  });
}

function workspace({
  book = readingBook(PAGE.current),
  resetUrlUpdateQueueOnMount = true,
  search = "",
}: WorkspaceSetup) {
  return (
    <NuqsTestingAdapter
      hasMemory
      onUrlUpdate={recordUrlUpdate}
      resetUrlUpdateQueueOnMount={resetUrlUpdateQueueOnMount}
      searchParams={search}
    >
      <GraphWorkspaceShell book={book} bookRefresh={SETTLED_BOOK_REFRESH} />
    </NuqsTestingAdapter>
  );
}

beforeEach(() => {
  urlState.updates.length = 0;
  fetchMock.mockReset();
  serve();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphWorkspaceShell person view", () => {
  it("offers a single start field and loads no graph until a character is chosen", async () => {
    renderWorkspace();

    expect(
      await screen.findByRole("heading", { name: copy.guided.start.title }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: EXPECTED_TEXT.summaryHeading }),
    ).not.toBeInTheDocument();
    expect(getRequests(API.summary)).toHaveLength(1);
    expect(getRequests(API.graph)).toEqual([]);
  });

  it("keeps only the path search among the toolbar controls until a character is chosen", async () => {
    renderWorkspace();
    await screen.findByRole("heading", { name: copy.guided.start.title });

    expect(screen.getByRole("button", { name: copy.pathEntry })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: copy.depth.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LABELS.filtersTrigger })).not.toBeInTheDocument();
  });

  it("hides the active filters until a character is chosen", async () => {
    renderWorkspace({ search: SEARCH.filters });
    await screen.findByRole("heading", { name: copy.guided.start.title });

    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();
  });

  it("leaves the focus off the start field when the page first opens", async () => {
    renderWorkspace();

    const card = await screen.findByRole("region", { name: copy.guided.start.title });

    expect(within(card).getByRole("combobox", { name: copy.picker.label })).not.toHaveFocus();
  });

  it("requests the graph around the character chosen by keyboard from the start field", async () => {
    renderWorkspace();

    await chooseGeraltFromStartField();

    await waitFor(() =>
      expect(requestParams(API.graph)).toEqual([
        { depth: "1", focusCharacterId: GERALT.id, mode: "all" },
      ]),
    );
  });

  it("replaces the start card with the map once a character is chosen from it", async () => {
    renderWorkspace();

    await chooseGeraltFromStartField();

    expect(await screen.findByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.guided.start.title }),
    ).not.toBeInTheDocument();
  });

  it("shows the character chosen from the start field in the toolbar field", async () => {
    renderWorkspace();

    await chooseGeraltFromStartField();

    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: copy.picker.caption })).toHaveTextContent(
        GERALT.name,
      ),
    );
  });

  it("asks for every relationship one step around the chosen character", async () => {
    renderWorkspace({ search: SEARCH.person });

    expect(await screen.findByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(requestParams(API.graph)).toEqual([
      { depth: "1", focusCharacterId: GERALT.id, mode: "all" },
    ]);
  });

  it("counts only the characters the map draws", async () => {
    renderWorkspace({ search: SEARCH.person });

    expect(
      await screen.findByText(EXPECTED_TEXT.peopleCounter, ANNOUNCED_ONLY),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: JASKIER.name })).not.toBeInTheDocument();
  });

  it("opens the details of a clicked character without moving the center", async () => {
    renderWorkspace({ search: SEARCH.person });

    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));

    expect(await screen.findByRole("heading", { name: CIRI.name })).toBeInTheDocument();
    expect(
      urlState.updates.filter((update) => update.searchParams.get("characterId") !== GERALT.id),
    ).toEqual([]);
  });

  it("opens a pair from the connections list without moving the center", async () => {
    renderWorkspace({ search: SEARCH.personList });

    await userEvent.click(await screen.findByRole("button", { name: LABELS.openGeraltCiri }));

    expect(
      await screen.findByRole("complementary", { name: LABELS.geraltCiriPanel }),
    ).toBeInTheDocument();
    expect(
      urlState.updates.filter((update) => update.searchParams.get("characterId") !== GERALT.id),
    ).toEqual([]);
  });

  it("switches between the map and the connections list keeping the center and depth", async () => {
    renderWorkspace({ search: `${SEARCH.person}&depth=2` });

    await userEvent.click(
      within(await screen.findByRole("radiogroup", { name: copy.personMode.label })).getByRole(
        "radio",
        { name: copy.personMode.list },
      ),
    );

    expect(await screen.findByRole("region", { name: copy.personList.title })).toBeInTheDocument();
    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        characterId: GERALT.id,
        depth: "2",
        personMode: "list",
      }),
    );

    await userEvent.click(
      within(screen.getByRole("radiogroup", { name: copy.personMode.label })).getByRole("radio", {
        name: copy.personMode.map,
      }),
    );

    expect(await screen.findByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: copy.personList.title })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({ characterId: GERALT.id, depth: "2" }),
    );
  });

  it("keeps the center, depth and filters in the URL after a switch to the list and back", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(
      within(screen.getByRole("radiogroup", { name: copy.personMode.label })).getByRole("radio", {
        name: copy.personMode.list,
      }),
    );
    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        categories: "romantic",
        characterId: GERALT.id,
        depth: "2",
        personMode: "list",
        types: "partner_of",
      }),
    );
    await userEvent.click(
      within(screen.getByRole("radiogroup", { name: copy.personMode.label })).getByRole("radio", {
        name: copy.personMode.map,
      }),
    );

    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        categories: "romantic",
        characterId: GERALT.id,
        depth: "2",
        types: "partner_of",
      }),
    );
  });

  it.each<{ mode: string; ready: { name: string; role: "button" | "region" }; search: string }>([
    { mode: "map", ready: { name: CIRI.name, role: "button" }, search: SEARCH.person },
    {
      mode: "list",
      ready: { name: copy.personList.title, role: "region" },
      search: SEARCH.personList,
    },
  ])("shows a single map or list switch in the $mode mode", async ({ ready, search }) => {
    renderWorkspace({ search });
    await screen.findByRole(ready.role, { name: ready.name });

    expect(screen.getAllByRole("radiogroup", { name: copy.personMode.label })).toHaveLength(1);
  });

  it("shows a single lines switch on the person map", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("button", { name: CIRI.name });

    expect(screen.getAllByRole("radiogroup", { name: copy.personLines.label })).toHaveLength(1);
  });

  it("leaves the lines switch out of the person list", async () => {
    renderWorkspace({ search: SEARCH.personList });
    await screen.findByRole("region", { name: copy.personList.title });

    expect(
      screen.queryByRole("radiogroup", { name: copy.personLines.label }),
    ).not.toBeInTheDocument();
  });

  it("says the character is unavailable when the book has no such character", async () => {
    serve({ graph: () => json({ message: "Character not found" }, 404) });
    renderWorkspace({ search: SEARCH.person });

    expect(
      await screen.findByRole("heading", { name: copy.states.unavailableCharacter.title }),
    ).toBeInTheDocument();
  });

  it("keeps the person map with a refresh notice when a refetch of the graph fails", async () => {
    serve({
      graph: vi
        .fn<GraphRoutes["graph"]>()
        .mockImplementationOnce(() => json(GRAPHS.person))
        .mockImplementation(() => json({ message: "Graph unavailable" }, 500)),
    });
    const { queryClient } = renderWorkspace({ search: SEARCH.person });
    const ciri = await screen.findByRole("button", { name: CIRI.name });

    await act(() => queryClient.invalidateQueries({ queryKey: relationshipKeys.workspaceScope }));

    expect(
      await screen.findByText(messages.common.refetchError, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CIRI.name })).toBe(ciri);
    expect(
      screen.queryByRole("heading", { name: copy.states.error.title }),
    ).not.toBeInTheDocument();
  });

  it("hides the previous map while the graph for a new reading position loads", async () => {
    const nextGraph = holdResponse();
    serve({
      graph: vi
        .fn<() => Promise<Response>>()
        .mockImplementationOnce(() => json(GRAPHS.person))
        .mockImplementation(() => nextGraph.promise),
    });
    const view = renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("button", { name: CIRI.name });

    view.rerender(workspace({ book: readingBook(PAGE.next), search: SEARCH.person }));

    await waitFor(() => expect(getRequests(API.graph)).toHaveLength(2));
    expect(screen.queryByText(CIRI.name)).not.toBeInTheDocument();
    expect(screen.getByText(copy.states.loading, ANNOUNCED_ONLY)).toBeInTheDocument();

    nextGraph.release(GRAPHS.nextPage);

    expect(await screen.findByRole("button", { name: JASKIER.name })).toBeInTheDocument();
  });

  it("brings the guided start back once the center is cleared", async () => {
    renderWorkspace({ search: SEARCH.person });
    expect(await screen.findByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.guided.start.title }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clearCenter }));

    expect(
      await screen.findByRole("heading", { name: copy.guided.start.title }),
    ).toBeInTheDocument();
  });

  it("moves the focus to the map status after a filter is dropped in the path form", async () => {
    renderWorkspace({ search: SEARCH.personFriends });
    await screen.findByText(copy.states.filteredEmpty.title);
    await userEvent.click(screen.getByRole("button", { name: copy.pathEntry }));
    await screen.findByRole("button", { name: copy.path.back });

    await userEvent.click(
      within(screen.getByRole("group", { name: filtersCopy.activeLabel })).getByRole("button", {
        name: LABELS.friendChip,
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: copy.path.back }));

    const status = await screen.findByText(EXPECTED_TEXT.peopleCounter, ANNOUNCED_ONLY);
    await waitFor(() => expect(status).toHaveFocus());
  });

  it("returns the focus to the details path button once the path closes", async () => {
    renderWorkspace({ search: SEARCH.person });

    await roundTripPathFromDetails(CIRI.name);

    await waitFor(() =>
      expect(
        within(screen.getByRole("complementary", { name: CIRI.name })).getByRole("button", {
          name: copy.panel.person.route.openPathSearch,
        }),
      ).toHaveFocus(),
    );
  });

  it("opens the path from the central character to the chosen one", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    const details = await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.click(
      within(details).getByRole("button", { name: copy.panel.person.route.openPathSearch }),
    );

    await waitFor(() =>
      expect([urlState.search.get("from"), urlState.search.get("to")]).toEqual([
        GERALT.id,
        CIRI.id,
      ]),
    );
  });

  it("offers no path from the central character's details", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: GERALT.name }));
    const details = await screen.findByRole("complementary", { name: GERALT.name });

    expect(
      within(details).queryByRole("button", { name: copy.panel.person.pathTo }),
    ).not.toBeInTheDocument();
    expect(
      within(details).queryByRole("button", { name: copy.panel.person.route.openPathSearch }),
    ).not.toBeInTheDocument();
    expect(
      within(details).queryByRole("button", { name: copy.panel.person.findPath }),
    ).not.toBeInTheDocument();
  });

  it("brings back the same character details and depth once the path closes", async () => {
    renderWorkspace({ search: `${SEARCH.person}&depth=2` });

    await roundTripPathFromDetails(CIRI.name);

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    expect(
      within(screen.getByRole("radiogroup", { name: copy.depth.label })).getByRole("radio", {
        name: translate("depth.short", { depth: 2 }),
      }),
    ).toBeChecked();
  });

  it("moves the focus to the filters button after a reset from the filtered empty notice", async () => {
    serve({
      graph: (url) => json(url.searchParams.has("categories") ? GRAPHS.personAlone : GRAPHS.person),
    });
    renderWorkspace({ search: SEARCH.personSocial });
    await screen.findByText(copy.states.filteredEmpty.title);
    const activeFilters = screen.getByRole("group", { name: filtersCopy.activeLabel });
    const rowReset = within(activeFilters).getByRole("button", { name: filtersCopy.clearAll });
    const [noticeReset] = screen
      .getAllByRole("button", { name: copy.filters.reset })
      .filter((button) => button !== rowReset);
    if (noticeReset === undefined) throw new Error("no reset in the filtered empty notice");

    await userEvent.click(noticeReset);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveFocus(),
    );
  });

  it("asks for the person graph without the chosen relationship types", async () => {
    renderWorkspace({ search: SEARCH.personPartners });

    expect(await screen.findByRole("button", { name: YENNEFER.name })).toBeInTheDocument();
    expect(requestParams(API.graph)).toEqual([
      { depth: "1", focusCharacterId: GERALT.id, mode: "all" },
    ]);
  });

  it("clears only the center from the picker field and keeps the filters and depth", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clearCenter }));

    expect(
      await screen.findByRole("heading", { name: copy.guided.start.title }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        categories: "romantic",
        depth: "2",
        types: "partner_of",
      }),
    );
  });

  it("moves the focus to the closed start field once the center is cleared", async () => {
    renderWorkspace({ search: SEARCH.personPartners });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.picker.clearCenter }));

    const card = await screen.findByRole("region", { name: copy.guided.start.title });
    const field = within(card).getByRole("combobox", { name: copy.picker.label });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute("aria-expanded", "false");
  });

  it("resets the filters from the active filters row and keeps the center and depth", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(
      within(screen.getByRole("group", { name: filtersCopy.activeLabel })).getByRole("button", {
        name: filtersCopy.clearAll,
      }),
    );

    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({ characterId: GERALT.id, depth: "2" }),
    );
  });

  it("resets the filters from the filters panel once applied and keeps the center and depth", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });
    const panel = await openFiltersPanel();

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.reset }));
    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({ characterId: GERALT.id, depth: "2" }),
    );
  });

  it("keeps the URL filters and the dialog after a reset until it is applied", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });
    const panel = await openFiltersPanel();

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.reset }));

    expect(screen.getByRole("dialog", { name: filtersCopy.title })).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        hidden: true,
        name: translateFilters("triggerCount", { count: 2 }),
      }),
    ).toBeInTheDocument();
    expect(Object.fromEntries(urlState.search)).toEqual({
      categories: "romantic",
      characterId: GERALT.id,
      depth: "2",
      types: "partner_of",
    });
  });

  it("writes nothing to the URL when the person filters are applied unchanged", async () => {
    renderWorkspace({ search: SEARCH.personFiltered });
    await screen.findByRole("button", { name: YENNEFER.name });
    const panel = await openFiltersPanel();
    const updatesBeforeApply = urlState.updates.length;

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
    expect(urlState.updates).toHaveLength(updatesBeforeApply);
    expect(Object.fromEntries(urlState.search)).toEqual({
      categories: "romantic",
      characterId: GERALT.id,
      depth: "2",
      types: "partner_of",
    });
  });

  it("drops the center, filters and depth on a map reset and brings the guided start back", async () => {
    renderWorkspace({ search: SEARCH.personDeep });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    expect(
      await screen.findByRole("heading", { name: copy.guided.start.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(Object.fromEntries(urlState.search)).toEqual({}));
  });

  it("moves the focus to the closed start field after a map reset", async () => {
    renderWorkspace({ search: SEARCH.personDeep });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    const card = await screen.findByRole("region", { name: copy.guided.start.title });
    const field = within(card).getByRole("combobox", { name: copy.picker.label });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute("aria-expanded", "false");
  });

  it("empties the URL on a map reset after filters were applied from the filters dialog", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("button", { name: YENNEFER.name });
    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.romantic);
    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));
    await waitFor(() => expect(urlState.search.get("categories")).toBe("romantic"));

    await userEvent.click(
      await screen.findByRole("button", { name: copy.network.controls.resetMap }),
    );

    await waitFor(() => expect(Object.fromEntries(urlState.search)).toEqual({}));
  });

  it("keeps a collapsed branch collapsed after filters are applied", async () => {
    serve({ graph: personBranchByFilters });
    renderWorkspace({ search: SEARCH.personBranch });
    await collapseCiriBranch();

    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.family);
    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { hidden: true, name: YENNEFER.name }),
      ).not.toBeInTheDocument(),
    );

    expect(await screen.findByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: JASKIER.name })).not.toBeInTheDocument();
  });

  it("keeps the chosen character open after filters are applied", async () => {
    serve({ graph: personBranchByFilters });
    renderWorkspace({ search: SEARCH.personBranch });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.family);
    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { hidden: true, name: YENNEFER.name }),
      ).not.toBeInTheDocument(),
    );

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
  });

  it("expands every branch again around a new central character", async () => {
    serve({ graph: () => json(GRAPHS.personBranch) });
    renderWorkspace({ search: SEARCH.personBranch });
    await collapseCiriBranch();

    await userEvent.click(screen.getByRole("button", { name: YENNEFER.name }));
    const details = await screen.findByRole("complementary", { name: YENNEFER.name });
    await userEvent.click(
      within(details).getByRole("button", { name: copy.panel.person.makeCenter }),
    );
    await waitFor(() => expect(urlState.search.get("characterId")).toBe(YENNEFER.id));

    expect(await screen.findByRole("button", { name: JASKIER.name })).toBeInTheDocument();
  });

  it("keeps all lines after a new central character is chosen", async () => {
    renderWorkspace({ search: SEARCH.personLinesAll });
    await userEvent.click(await screen.findByRole("button", { name: YENNEFER.name }));
    const details = await screen.findByRole("complementary", { name: YENNEFER.name });

    await userEvent.click(
      within(details).getByRole("button", { name: copy.panel.person.makeCenter }),
    );
    await waitFor(() => expect(urlState.search.get("characterId")).toBe(YENNEFER.id));

    expect(urlState.search.get("lines")).toBe("all");
  });
});

describe("GraphWorkspaceShell person view at phone width", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
  });

  it("shows a single map or list switch on the person map", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("button", { name: LABELS.linesMenuPrimary });

    expect(screen.getAllByRole("radiogroup", { name: copy.personMode.label })).toHaveLength(1);
  });

  it("names the lines menu after the main lines on the person map", async () => {
    renderWorkspace({ search: SEARCH.person });

    expect(
      await screen.findByRole("button", { name: LABELS.linesMenuPrimary }),
    ).toBeInTheDocument();
  });

  it("offers the lines as a menu instead of a segmented switch", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("button", { name: LABELS.linesMenuPrimary });

    expect(
      screen.queryByRole("radiogroup", { name: copy.personLines.label }),
    ).not.toBeInTheDocument();
  });

  it("leaves the lines menu out of the person list", async () => {
    renderWorkspace({ search: SEARCH.personList });
    await screen.findByRole("region", { name: copy.personList.title });

    expect(screen.getByRole("radiogroup", { name: copy.personMode.label })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LABELS.linesMenuPrimary })).not.toBeInTheDocument();
  });

  it("switches the map to all lines from the lines menu", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: LABELS.linesMenuPrimary }));

    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: copy.personLines.all }));

    await waitFor(() => expect(urlState.search.get("lines")).toBe("all"));
    expect(await screen.findByRole("button", { name: LABELS.linesMenuAll })).toBeInTheDocument();
  });
});

describe("GraphWorkspaceShell family tree view", () => {
  it("offers the start card with the family tree description and a single field before a character is chosen", async () => {
    renderWorkspace({ search: SEARCH.treeStart });

    const card = await screen.findByRole("region", { name: copy.guided.start.title });

    expect(within(card).getByText(copy.guided.start.description.tree)).toBeInTheDocument();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(within(card).getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
  });

  it("requests no family tree until a character is chosen from the start card", async () => {
    renderWorkspace({ search: SEARCH.treeStart });

    await screen.findByRole("region", { name: copy.guided.start.title });

    expect(getRequests(API.graph)).toEqual([]);
  });

  it("leaves the generations and the tree options out of the toolbar before a character is chosen", async () => {
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });

    expect(screen.getByRole("button", { name: copy.help.trigger })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: LABELS.generationsTrigger }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LABELS.filtersTrigger })).not.toBeInTheDocument();
  });

  it("requests the family tree around the character chosen by keyboard from the start card", async () => {
    serve({ graph: () => json({ ...FAMILY_TREE_WITH_SPOUSE, focusCharacterId: GERALT.id }) });
    renderWorkspace({ search: SEARCH.treeStart });

    await chooseGeraltFromStartField();

    await waitFor(() =>
      expect(requestParams(API.graph)).toEqual([
        {
          ancestors: "2",
          descendants: "2",
          focusCharacterId: GERALT.id,
          projection: "family_tree",
        },
      ]),
    );
  });

  it("brings the start card back with the focus on its closed field once the tree center is cleared", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(await screen.findByRole("button", { name: copy.picker.clear }));

    const card = await screen.findByRole("region", { name: copy.guided.start.title });
    const field = within(card).getByRole("combobox", { name: copy.picker.label });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute("aria-expanded", "false");
  });

  it("asks for the family tree projection without relationship filters", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    expect(await screen.findByRole("button", { name: YENNEFER.name })).toBeInTheDocument();
    expect(requestParams(API.graph)).toEqual([
      { ancestors: "2", descendants: "2", focusCharacterId: CIRI.id, projection: "family_tree" },
    ]);
  });

  it("offers no relationship filters even when the link carries a category", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    await screen.findByRole("button", { name: YENNEFER.name });

    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();
    const options = await openTreeOptions(0);
    expect(within(options).queryByText(copy.filters.panel.categories)).not.toBeInTheDocument();
    expect(within(options).queryByText(copy.filters.panel.types)).not.toBeInTheDocument();
  });

  it("lists five optional links and keeps parents and children always on", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    const options = await openTreeOptions(0);

    expect(options).toHaveAccessibleDescription(copy.treeOptions.lineage);
    expect(within(options).getByText(copy.treeOptions.section)).toBeInTheDocument();
    expect(within(options).getAllByRole("checkbox")).toEqual(
      [
        copy.treeOptions.marriages,
        copy.treeOptions.siblings,
        copy.treeOptions.guardians,
        copy.treeOptions.distant,
        copy.treeOptions.exUnions,
      ].map((name) => within(options).getByRole("checkbox", { name })),
    );
  });

  it("starts with every link but former marriages on and nothing to reset", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    const options = await openTreeOptions(0);

    expect(within(options).getAllByRole("checkbox", { checked: true })).toHaveLength(4);
    expect(within(options).getByRole("checkbox", { checked: false })).toHaveAccessibleName(
      copy.treeOptions.exUnions,
    );
    expect(within(options).getByRole("button", { name: filtersCopy.reset })).toBeDisabled();
  });

  it("drops marriages from the link once they are unchecked", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });
    const options = await openTreeOptions(0);

    await userEvent.click(
      within(options).getByRole("checkbox", { name: copy.treeOptions.marriages }),
    );
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(urlState.search.get("treeLinks")).toBe("siblings,guardians,distant"),
    );
  });

  it("counts the links changed from the defaults as one filter and offers the reset when the link turns them all off", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeNoLinks });
    await screen.findByRole("button", { name: YENNEFER.name });

    expect(within(treeOptionsTrigger(1)).getByText("1")).toBeInTheDocument();

    const options = await openTreeOptions(1);

    expect(within(options).getByRole("button", { name: filtersCopy.reset })).toBeEnabled();
  });

  it("shows a chip for each link hidden from the defaults and counts them as one filter on the filters button", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeMarriagesOnly });
    await screen.findByRole("button", { name: YENNEFER.name });

    const activeFilters = screen.getByRole("group", { name: filtersCopy.activeLabel });

    expect(within(activeFilters).getAllByRole("button")).toEqual(
      [
        LABELS.treeSiblingsChip,
        LABELS.treeGuardiansChip,
        LABELS.treeDistantChip,
        filtersCopy.clearAll,
      ].map((name) => within(activeFilters).getByRole("button", { name })),
    );
    expect(treeOptionsTrigger(1)).toBeInTheDocument();
  });

  it("turns a hidden link back on from its chip without applying the filters", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeMarriagesOnly });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: LABELS.treeGuardiansChip }));

    await waitFor(() => expect(urlState.search.get("treeLinks")).toBe("marriages,guardians"));
    const activeFilters = screen.getByRole("group", { name: filtersCopy.activeLabel });
    expect(within(activeFilters).getAllByRole("button")).toEqual(
      [LABELS.treeSiblingsChip, LABELS.treeDistantChip, filtersCopy.clearAll].map((name) =>
        within(activeFilters).getByRole("button", { name }),
      ),
    );
    expect(treeOptionsTrigger(1)).toBeInTheDocument();
  });

  it("restores the default links from the chips row and moves the focus to the filters button", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeMarriagesOnly });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(
      within(screen.getByRole("group", { name: filtersCopy.activeLabel })).getByRole("button", {
        name: filtersCopy.clearAll,
      }),
    );

    await waitFor(() => expect(urlState.search.get("treeLinks")).toBeNull());
    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();
    await waitFor(() => expect(treeOptionsTrigger(0)).toHaveFocus());
  });

  it("checks the default links again on a reset from the tree options and keeps the link", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeMarriagesOnly });
    await screen.findByRole("button", { name: YENNEFER.name });
    const options = await openTreeOptions(1);

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.reset }));

    expect(within(options).getAllByRole("checkbox", { checked: true })).toEqual(
      [
        copy.treeOptions.marriages,
        copy.treeOptions.siblings,
        copy.treeOptions.guardians,
        copy.treeOptions.distant,
      ].map((name) => within(options).getByRole("checkbox", { name })),
    );
    expect(
      screen.getByRole("button", {
        hidden: true,
        name: translateFilters("triggerCount", { count: 1 }),
      }),
    ).toBeInTheDocument();
    expect(urlState.search.get("treeLinks")).toBe("marriages");
  });

  it("restores the default links from the tree options once the reset is applied", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.treeMarriagesOnly });
    await screen.findByRole("button", { name: YENNEFER.name });
    const options = await openTreeOptions(1);

    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.reset }));
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(urlState.search.get("treeLinks")).toBeNull());
    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();
  });

  it("picks the generations up and down from worded choices instead of dropdowns", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: LABELS.generationsTrigger }));
    const generations = await screen.findByRole("dialog", { name: copy.generations.title });
    const ancestors = within(generations).getByRole("radiogroup", {
      name: copy.generations.ancestors,
    });
    const descendants = within(generations).getByRole("radiogroup", {
      name: copy.generations.descendants,
    });

    expect(within(generations).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(ancestors).getAllByRole("radio")).toEqual(
      [
        copy.generations.options.ancestors.parents,
        copy.generations.options.ancestors.grandparents,
        copy.generations.options.ancestors.greatGrandparents,
      ].map((name) => within(ancestors).getByRole("radio", { name })),
    );
    expect(within(descendants).getAllByRole("radio")).toEqual(
      [
        copy.generations.options.descendants.children,
        copy.generations.options.descendants.grandchildren,
        copy.generations.options.descendants.greatGrandchildren,
      ].map((name) => within(descendants).getByRole("radio", { name })),
    );
  });

  it("asks for three generations of ancestors once the great-grandparents are chosen", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });
    await userEvent.click(screen.getByRole("button", { name: LABELS.generationsTrigger }));
    const generations = await screen.findByRole("dialog", { name: copy.generations.title });
    const ancestors = within(generations).getByRole("radiogroup", {
      name: copy.generations.ancestors,
    });

    await userEvent.click(
      within(ancestors).getByRole("radio", {
        name: copy.generations.options.ancestors.greatGrandparents,
      }),
    );

    await waitFor(() => expect(urlState.search.get("treeUp")).toBe("3"));
    expect(urlState.search.get("treeDown")).toBeNull();
    await waitFor(() =>
      expect(requestParams(API.graph).at(-1)).toEqual({
        ancestors: "3",
        descendants: "2",
        focusCharacterId: CIRI.id,
        projection: "family_tree",
      }),
    );
    expect(
      await screen.findByRole("button", {
        name: translate("generations.triggerName", {
          value: translate("generations.value", { down: 2, up: 3 }),
        }),
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: copy.generations.title })).toBeInTheDocument();
  });

  it("opens the details of a character found in the tree search and keeps the branch on its root", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json({ ...FAMILY_TREE, ancestors: 3, descendants: 3 }) });
    renderWorkspace({ search: SEARCH.treeDeep });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.treeSearch.trigger }));
    const results = await screen.findByRole("listbox", { name: copy.treeSearch.results });
    await userEvent.click(
      within(results).getByRole("option", {
        name: (accessibleName) => accessibleName.includes(YENNEFER.name),
      }),
    );

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(urlState.search.get("characterId")).toBe(CIRI.id);
  });

  it("leaves a character hidden by the tree links out of the tree search", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE_WITH_SPOUSE) });
    renderWorkspace({ search: SEARCH.treeNoLinks });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("button", { name: copy.treeSearch.trigger }));
    const results = await screen.findByRole("listbox", { name: copy.treeSearch.results });

    expect(
      within(results).getByRole("option", {
        name: (accessibleName) => accessibleName.includes(YENNEFER.name),
      }),
    ).toBeInTheDocument();
    expect(
      within(results).queryByRole("option", {
        name: (accessibleName) => accessibleName.includes(GERALT.name),
      }),
    ).not.toBeInTheDocument();
  });

  it("puts the only scope switch of the character branch into the tree group of its toolbar", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    const tree = screen.getByRole("group", { name: copy.toolbar.sections.tree });
    expect(screen.getAllByRole("radiogroup", { name: copy.treeScope.label })).toEqual([
      within(tree).getByRole("radiogroup", { name: copy.treeScope.label }),
    ]);
  });

  it("moves the focus to the whole genealogy option in the mode line once the branch switches to it", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ genealogy: () => json(GENEALOGY), graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(
      within(screen.getByRole("group", { name: copy.toolbar.sections.tree })).getByRole("radio", {
        name: copy.treeScope.full,
      }),
    );

    await waitFor(() => expect(urlState.search.get("treeScope")).toBe("full"));
    expect(
      screen.queryByRole("group", { name: copy.toolbar.sections.tree }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: copy.treeScope.full })).toHaveFocus(),
    );
  });

  it("moves the focus to the branch option in the tree group once the whole genealogy switches to it", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ genealogy: () => json(GENEALOGY), graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.genealogyCentered });
    await screen.findByRole("button", { name: YENNEFER.name });

    await userEvent.click(screen.getByRole("radio", { name: copy.treeScope.branch }));

    const tree = await screen.findByRole("group", { name: copy.toolbar.sections.tree });
    await waitFor(() =>
      expect(within(tree).getByRole("radio", { name: copy.treeScope.branch })).toHaveFocus(),
    );
  });

  it("opens a relative's details with the actions to center, profile and path", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    await userEvent.click(await screen.findByRole("button", { name: YENNEFER.name }));

    const details = await screen.findByRole("complementary", { name: YENNEFER.name });
    expect(
      within(details).getByRole("heading", { name: copy.tree.panel.heading.character }),
    ).toBeInTheDocument();
    expect(
      within(details).getByRole("button", { name: copy.tree.panel.makeCenter }),
    ).toBeInTheDocument();
    expect(
      within(details).getByRole("link", { name: copy.tree.panel.profile }),
    ).toBeInTheDocument();
    expect(
      within(details).getByRole("button", { name: copy.tree.panel.findPath }),
    ).toBeInTheDocument();
  });

  it("closes a spouse's details and names them once marriages are hidden", async () => {
    serve({ graph: () => json(FAMILY_TREE_WITH_SPOUSE) });
    renderWorkspace({ search: SEARCH.tree });
    await userEvent.click(await screen.findByRole("button", { name: GERALT.name }));
    await screen.findByRole("complementary", { name: GERALT.name });
    const options = await openTreeOptions(0);

    await userEvent.click(
      within(options).getByRole("checkbox", { name: copy.treeOptions.marriages }),
    );
    await userEvent.click(within(options).getByRole("button", { name: filtersCopy.apply }));

    const notice = await screen.findByText(LABELS.geraltFiltered);
    expect(screen.getAllByRole("status").some((region) => region.contains(notice))).toBe(true);
    expect(screen.queryByRole("complementary", { name: GERALT.name })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.tree.hiddenSelection.action.filtered }),
    ).toBeInTheDocument();
  });

  it("offers no make-center action in the central character's details", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));

    const details = await screen.findByRole("complementary", { name: CIRI.name });
    expect(
      within(details).queryByRole("button", { name: copy.tree.panel.makeCenter }),
    ).not.toBeInTheDocument();
    expect(
      within(details).getByRole("link", { name: copy.tree.panel.profile }),
    ).toBeInTheDocument();
    expect(
      within(details).getByRole("button", { name: copy.tree.panel.findPath }),
    ).toBeInTheDocument();
  });

  it("lists the tree's pairs with the kind of parenthood that links them", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    const list = await screen.findByRole("region", { name: copy.tree.list.title });
    const pair = within(list).getByRole("button", { name: LABELS.openCiriYennefer });

    expect(within(pair).getByText(LABELS.ciriYenneferPair)).toBeInTheDocument();
    expect(within(pair).getByText(copy.tree.lineageKinds.adoptive)).toBeInTheDocument();
  });

  it("offers the family branch help as a side panel from its single entry in the page header", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });

    expect(screen.getAllByRole("button", { name: copy.help.trigger })).toHaveLength(1);
    await userEvent.click(
      within(screen.getByRole("banner")).getByRole("button", { name: copy.help.trigger }),
    );

    const help = await screen.findByRole("complementary", { name: copy.help.title });
    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(EXPECTED_TEXT.treeHelpHeadings);
  });

  it("offers the whole genealogy help as a side panel from its single entry in the page header", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.genealogy });

    expect(screen.getAllByRole("button", { name: copy.help.trigger })).toHaveLength(1);
    await userEvent.click(
      within(screen.getByRole("banner")).getByRole("button", { name: copy.help.trigger }),
    );

    const help = await screen.findByRole("complementary", { name: copy.help.title });
    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(EXPECTED_TEXT.genealogyHelpHeadings);
  });

  it("sums up the family branch as characters, linked pairs and relationships", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    const stats = await screen.findByRole("list", { name: copy.tree.stats.label });

    expect(
      within(stats)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(EXPECTED_TEXT.treeStats);
  });

  it("shows no tree counters before a character is chosen", async () => {
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });

    expect(screen.queryByRole("list", { name: copy.tree.stats.label })).not.toBeInTheDocument();
    expect(screen.queryByText(copy.tree.stats.characters)).not.toBeInTheDocument();
  });

  it("shows no tree counters over the whole genealogy", async () => {
    serve({ genealogy: () => json(GENEALOGY) });
    renderWorkspace({ search: SEARCH.genealogy });
    await screen.findByText(EXPECTED_TEXT.genealogyCounter, ANNOUNCED_ONLY);

    expect(screen.queryByRole("list", { name: copy.tree.stats.label })).not.toBeInTheDocument();
  });

  it("drops the tree counters while the map is in full screen", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("list", { name: copy.tree.stats.label });

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));

    await screen.findByRole("button", { name: copy.canvas.exitFullscreen });
    expect(screen.queryByRole("list", { name: copy.tree.stats.label })).not.toBeInTheDocument();
  });

  it("leaves the branch counter sentence to screen readers once the counter cards show it", async () => {
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });

    const announcement = await screen.findByText(EXPECTED_TEXT.treeCounter, ANNOUNCED_ONLY);

    expect(screen.getAllByText(EXPECTED_TEXT.treeCounter)).toEqual([announcement]);
  });

  it("keeps the visible whole genealogy counter sentence beside its announcement", async () => {
    serve({ genealogy: () => json(GENEALOGY) });
    renderWorkspace({ search: SEARCH.genealogy });

    const announcement = await screen.findByText(EXPECTED_TEXT.genealogyCounter, ANNOUNCED_ONLY);
    const sentences = screen.getAllByText(EXPECTED_TEXT.genealogyCounter);

    expect(sentences.filter((sentence) => sentence !== announcement)).toHaveLength(1);
  });

  it("selects a relative picked in the whole genealogy details without leaving the whole genealogy", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ genealogy: () => json(GENEALOGY) });
    renderWorkspace({ search: SEARCH.genealogy });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    const details = await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.click(
      within(details).getByRole("button", { name: startingWith(LABELS.yenneferRelative) }),
    );

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(urlState.search.get("treeScope")).toBe("full");
  });

  it("opens the branch of a character chosen in the whole genealogy as a new history entry", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ genealogy: () => json(GENEALOGY), graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.genealogy });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    const details = await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.click(
      within(details).getByRole("button", { name: copy.genealogy.panel.openBranch }),
    );

    await waitFor(() =>
      expect(
        urlState.updates.map(({ options, searchParams }) => ({
          characterId: searchParams.get("characterId"),
          history: options.history,
          treeScope: searchParams.get("treeScope"),
          view: searchParams.get("view"),
        })),
      ).toContainEqual({ characterId: CIRI.id, history: "push", treeScope: null, view: "tree" }),
    );
  });
});

describe("GraphWorkspaceShell network view", () => {
  it("asks for the whole network clustered by group, around no character", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    expect(await screen.findByText(EXPECTED_TEXT.groupsCounter)).toBeInTheDocument();
    expect(requestParams(API.graph)).toEqual([{ clusterBy: "group", mode: "all" }]);
  });

  it("asks for the network without its relationship filters too while they are active and the search is closed", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });

    await waitFor(() =>
      expect(requestParams(API.graph)).toContainEqual({ clusterBy: "group", mode: "all" }),
    );
  });

  it("drops a legacy grouping other than by group from the address and keeps the filters", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ resetUrlUpdateQueueOnMount: false, search: SEARCH.networkImportanceFamily });

    await waitFor(() => expect(urlState.search.get("networkGroup")).toBeNull());
    expect(urlState.search.get("categories")).toBe("family");
  });

  it("opens the group map of a legacy link grouped by group", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkLegacyGroupFocus });

    const breadcrumb = await screen.findByRole("navigation", {
      name: copy.network.focus.breadcrumb,
    });

    expect(within(breadcrumb).getByRole("link", { name: GROUPS.witchers })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows every group on the overview at once", async () => {
    serve({ graph: () => json(GRAPHS.networkGuilds) });
    renderWorkspace({ search: SEARCH.network });

    await screen.findByRole("button", { name: GROUPS.lastGuild });

    expect(screen.getAllByRole("button", { name: startingWith("Guild ") })).toHaveLength(
      GUILDS.length,
    );
  });

  it("starts on an overview of group cards without any character card", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    expect(await screen.findByRole("button", { name: GROUPS.witchers })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: GROUPS.lodge })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: GERALT.name })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: CIRI.name })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: YENNEFER.name })).not.toBeInTheDocument();
  });

  it("opens a clicked group's details in the overview without entering its map", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openGroupDetails(GROUPS.witchers);

    expect(
      within(canvasCharacters()).queryByRole("button", { name: GERALT.name }),
    ).not.toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBeNull();
  });

  it("opens a clicked group's short details without tabs and with a way into its map", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    const details = await openGroupDetails(GROUPS.witchers);

    expect(within(details).queryByRole("tablist")).not.toBeInTheDocument();
    expect(
      within(details).getByRole("button", { name: copy.networkGroup.openMap }),
    ).toBeInTheDocument();
  });

  it("opens the open group's details on its members tab next to its linked groups", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openGroup(GROUPS.witchers);

    const details = screen.getByRole("complementary", { name: GROUPS.witchers });
    expect(
      within(details)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual([LABELS.witchersMembersTab, LABELS.witchersLinksTab]);
    expect(within(details).getByRole("tab", { selected: true })).toHaveAccessibleName(
      LABELS.witchersMembersTab,
    );
  });

  it("enters a group's map from its details as a new history entry that stays in the network", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openGroup(GROUPS.witchers);

    expect(
      urlState.updates.map(({ options, searchParams }) => ({
        focus: searchParams.get("networkFocus"),
        history: options.history,
        view: searchParams.get("view"),
      })),
    ).toContainEqual({ focus: IDS.witchers, history: "push", view: "network" });
  });

  it("shows the opened group's members under a breadcrumb back to the whole network", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    const breadcrumb = await openGroup(GROUPS.witchers);

    expect(
      within(breadcrumb).getByRole("button", { name: copy.network.focus.overview }),
    ).toBeInTheDocument();
    expect(within(breadcrumb).getByRole("link", { name: GROUPS.witchers })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const characters = within(canvasCharacters());
    expect(characters.getByRole("button", { name: GERALT.name })).toBeInTheDocument();
    expect(characters.getByRole("button", { name: CIRI.name })).toBeInTheDocument();
    expect(characters.queryByRole("button", { name: YENNEFER.name })).not.toBeInTheDocument();
  });

  it("drops the whole-network counters on a group map", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("list", { name: copy.network.stats.label });

    await openGroup(GROUPS.witchers);

    expect(screen.queryByRole("list", { name: copy.network.stats.label })).not.toBeInTheDocument();
  });

  it("counts the opened group's shown members, their pairs and its linked groups", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openGroup(GROUPS.witchers);

    expect(await screen.findByText(EXPECTED_TEXT.witchersCounter)).toBeInTheDocument();
  });

  it("returns to the overview from the breadcrumb without asking for the graph again", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const breadcrumb = await openGroup(GROUPS.witchers);

    await userEvent.click(
      within(breadcrumb).getByRole("button", { name: copy.network.focus.overview }),
    );

    expect(await screen.findByRole("button", { name: GROUPS.witchers })).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: copy.network.focus.breadcrumb }),
    ).not.toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBeNull();
    expect(getRequests(API.graph)).toHaveLength(1);
  });

  it("drops the open-map button from the details of the group whose map is open", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openGroup(GROUPS.witchers);

    const details = screen.getByRole("complementary", { name: GROUPS.witchers });
    expect(
      within(details).queryByRole("button", { name: copy.networkGroup.openMap }),
    ).not.toBeInTheDocument();
  });

  it("opens the members tab of the open group from the map's character list button", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGroup(GROUPS.witchers);
    await userEvent.click(
      within(screen.getByRole("complementary", { name: GROUPS.witchers })).getByRole("button", {
        name: copy.panel.close,
      }),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: copy.network.focus.openMembers }),
    );

    const details = await screen.findByRole("complementary", { name: GROUPS.witchers });
    expect(within(details).getByRole("tab", { selected: true })).toHaveAccessibleName(
      LABELS.witchersMembersTab,
    );
  });

  it("drops a character chosen on a group map once the breadcrumb leads back to the network", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGeraltOnGroupMap();
    const breadcrumb = screen.getByRole("navigation", { name: copy.network.focus.breadcrumb });

    await userEvent.click(
      within(breadcrumb).getByRole("button", { name: copy.network.focus.overview }),
    );

    await screen.findByRole("button", { name: GROUPS.witchers });
    expect(screen.queryByRole("complementary", { name: GERALT.name })).not.toBeInTheDocument();
  });

  it("keeps the chosen group's details once the breadcrumb leads back to the network", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const breadcrumb = await openGroup(GROUPS.witchers);

    await userEvent.click(
      within(breadcrumb).getByRole("button", { name: copy.network.focus.overview }),
    );

    await screen.findByRole("button", { name: GROUPS.witchers });
    const details = screen.getByRole("complementary", { name: GROUPS.witchers });
    expect(
      within(details).getByRole("button", { name: copy.networkGroup.openMap }),
    ).toBeInTheDocument();
  });

  it("opens a link between groups counting a pair with several relation records once", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });

    const panel = await openGroupLink();

    expect(
      within(panel).getByText((_, element) => element?.textContent === LABELS.lodgeWitchersPairs),
    ).toBeInTheDocument();
  });

  it("opens the group's members once the link between groups is explored from its side", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });
    const panel = await openGroupLink();

    await userEvent.click(within(panel).getByRole("button", { name: LABELS.exploreWitchers }));

    const details = await screen.findByRole("complementary", { name: GROUPS.witchers });
    const membersTab = await within(details).findByRole("tab", { selected: true });
    expect(membersTab).toHaveAccessibleName(LABELS.witchersMembersTab);
    await waitFor(() => expect(membersTab).toHaveFocus());
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBe(IDS.witchers));
  });

  it("drops the overview link between groups once history returns to a group map", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    const view = renderWorkspace({ search: SEARCH.network });
    const panel = await openGroupLink();
    await userEvent.click(within(panel).getByRole("button", { name: LABELS.exploreWitchers }));
    await screen.findByRole("navigation", { name: copy.network.focus.breadcrumb });
    goToHistoryEntry(view, new URLSearchParams({ view: "network" }));
    await screen.findByRole("complementary", { name: LABELS.lodgeWitchersPanel });

    goToHistoryEntry(view, new URLSearchParams({ networkFocus: IDS.witchers, view: "network" }));

    await screen.findByRole("navigation", { name: copy.network.focus.breadcrumb });
    expect(
      screen.queryByRole("complementary", { name: LABELS.lodgeWitchersPanel }),
    ).not.toBeInTheDocument();
  });

  it("keeps both groups collapsed on the overview while their link is open", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });

    await openGroupLink();

    expect(screen.getByRole("button", { name: GROUPS.witchers })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: GROUPS.lodge })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: GERALT.name })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: YENNEFER.name })).not.toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBeNull();
  });

  it("names the filters hiding a searched character and offers their reset", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });

    await pickFilteredOutCharacter(YENNEFER.name);

    expect(await screen.findByText(LABELS.yenneferFilteredOut)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: LABELS.resetYennefer })).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: filtersCopy.activeLabel })).getByRole("button", {
        name: filtersCopy.clearAll,
      }),
    ).toBeInTheDocument();
  });

  it("keeps the filters when a character hidden by them is picked in the search", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });

    await pickFilteredOutCharacter(YENNEFER.name);
    await screen.findByText(LABELS.yenneferFilteredOut);

    expect(screen.getByRole("button", { name: LABELS.familyChip })).toBeInTheDocument();
    expect(urlState.search.get("categories")).toBe("family");
  });

  it("drops the filters once the hidden character's own reset is clicked", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await pickFilteredOutCharacter(YENNEFER.name);

    await userEvent.click(await screen.findByRole("button", { name: LABELS.resetYennefer }));

    await waitFor(() => expect(urlState.search.get("categories")).toBeNull());
  });

  it("keeps the filters that do not hide the searched character once its reset is clicked", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamilyMajor });
    await pickFilteredOutCharacter(YENNEFER.name);

    await userEvent.click(await screen.findByRole("button", { name: LABELS.resetYennefer }));

    await waitFor(() => expect(urlState.search.get("categories")).toBeNull());
    expect(urlState.search.get("networkRoles")).toBe("major");
  });

  it("shows the hidden character on its group map once its reset is clicked", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await pickFilteredOutCharacter(YENNEFER.name);

    await userEvent.click(await screen.findByRole("button", { name: LABELS.resetYennefer }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBe(IDS.lodge));
  });

  it("drops the group map's character once the blocked group's reset leads back to the whole network", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkWitchers });
    await openGeraltOnGroupMap();
    await pickSearchResult({ name: GROUPS.lodge, section: copy.networkSearch.blocked });

    await userEvent.click(await screen.findByRole("button", { name: LABELS.resetLodge }));

    await screen.findByRole("complementary", { name: GROUPS.lodge });
    expect(screen.queryByRole("complementary", { name: GERALT.name })).not.toBeInTheDocument();
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBeNull());
  });

  it("removes only the group filter from its chip", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkWitchersMajor });

    await userEvent.click(await screen.findByRole("button", { name: LABELS.witchersChip }));

    await waitFor(() => expect(urlState.search.get("networkGroups")).toBeNull());
    expect(urlState.search.get("networkRoles")).toBe("major");
  });

  it("clears the group and role filters together from clear all", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkWitchersMajor });
    const active = await screen.findByRole("group", { name: filtersCopy.activeLabel });

    await userEvent.click(within(active).getByRole("button", { name: filtersCopy.clearAll }));

    await waitFor(() =>
      expect(["networkGroups", "networkRoles"].map((key) => urlState.search.get(key))).toEqual([
        null,
        null,
      ]),
    );
  });

  it("opens the map help from the page header as its steps in the side panel", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("button", { name: GROUPS.witchers });

    await userEvent.click(
      within(screen.getByRole("banner")).getByRole("button", { name: NETWORK_PANELS.help.trigger }),
    );

    const help = await screen.findByRole("complementary", { name: NETWORK_PANELS.help.title });

    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(EXPECTED_TEXT.networkHelpSteps);
  });

  it("brings the group details back once the help opened over them closes", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGroupDetails(GROUPS.witchers);
    const help = await openNetworkPanel(NETWORK_PANELS.help);
    expect(screen.queryByRole("complementary", { name: GROUPS.witchers })).not.toBeInTheDocument();

    await userEvent.click(within(help).getByRole("button", { name: NETWORK_PANELS.help.close }));

    expect(await screen.findByRole("complementary", { name: GROUPS.witchers })).toBeInTheDocument();
  });

  it("keeps the current network on screen until applied filters bring the new one", async () => {
    const filtered = holdResponse();
    serve({
      graph: (url) =>
        url.searchParams.has("categories") ? filtered.promise : json(GRAPHS.network),
    });
    renderWorkspace({ search: SEARCH.network });
    const filters = await openFiltersPanel();
    await checkFilter(filters, FILTER_OPTIONS.family);

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(getRequests(API.graph)).toHaveLength(2));
    expect(screen.getByRole("button", { name: GROUPS.lodge })).toBeInTheDocument();
    filtered.release(GRAPHS.networkFamily);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: GROUPS.lodge })).not.toBeInTheDocument(),
    );
  });

  it("leaves the group map and selects the group picked in the search", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGroup(GROUPS.witchers);

    await pickSearchResult({ name: GROUPS.lodge, section: copy.networkSearch.groups });

    expect(await screen.findByRole("complementary", { name: GROUPS.lodge })).toBeInTheDocument();
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBeNull());
  });

  it("leaves the group map for a group picked in the search as a new history entry", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGroup(GROUPS.witchers);

    await pickSearchResult({ name: GROUPS.lodge, section: copy.networkSearch.groups });

    await waitFor(() =>
      expect(
        urlState.updates.map(({ options, searchParams }) => ({
          focus: searchParams.get("networkFocus"),
          history: options.history,
        })),
      ).toContainEqual({ focus: null, history: "push" }),
    );
  });

  it("adds no history entry when a member of the open group is picked in the search", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGroup(GROUPS.witchers);
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBe(IDS.witchers));
    const entriesBefore = urlState.updates.length;

    await pickSearchResult({ name: CIRI.name, section: copy.networkSearch.characters });

    await screen.findByRole("complementary", { name: CIRI.name });
    expect(
      urlState.updates.slice(entriesBefore).filter(({ options }) => options.history === "push"),
    ).toEqual([]);
  });

  it("brings the overview group details back once history returns from its group map", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    const view = renderWorkspace({ search: SEARCH.network });
    await openGeraltOnGroupMap();

    goToHistoryEntry(view, new URLSearchParams({ view: "network" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("navigation", { name: copy.network.focus.breadcrumb }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(screen.getByRole("complementary", { name: GROUPS.witchers })).getByRole("button", {
        name: copy.networkGroup.openMap,
      }),
    ).toBeInTheDocument();
  });

  it("returns the focus to the group opened over another selection once the details close", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openGeraltOnGroupMap();
    const lodge = screen.getByRole("button", { name: GROUPS.lodge });
    await userEvent.click(lodge);
    await screen.findByRole("complementary", { name: GROUPS.lodge });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(lodge).toHaveFocus());
  });

  it("returns the focus to the character picked from the open group's members once its details close", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const group = await openGroupDetails(GROUPS.witchers);
    const members = within(group).getByRole("region", { name: copy.networkGroup.members.title });
    await userEvent.click(within(members).getByRole("button", { name: GERALT.name }));
    await screen.findByRole("complementary", { name: GERALT.name });

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(within(canvasCharacters()).getByRole("button", { name: GERALT.name })).toHaveFocus(),
    );
  });

  it("keeps the group map the filters emptied under its name", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkLodgeFamily });

    await screen.findByRole("heading", { name: copy.network.states.filtered.title });

    const breadcrumb = screen.getByRole("navigation", { name: copy.network.focus.breadcrumb });
    expect(within(breadcrumb).getByRole("link", { name: GROUPS.lodge })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(urlState.search.get("networkFocus")).toBe(IDS.lodge);
  });

  it("keeps a group map missing from a partial network in the address", async () => {
    serve({ graph: () => json(GRAPHS.networkPartial) });
    renderWorkspace({ search: SEARCH.networkMissingFocus });

    expect(
      await screen.findByRole("heading", { name: copy.network.states.focusUnconfirmed.title }),
    ).toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBe(IDS.missingGroup);
  });

  it("keeps a group map in the address while the whole network fails to confirm it", async () => {
    serve({
      graph: (url) =>
        url.searchParams.has("categories")
          ? json(GRAPHS.networkFamily)
          : json({ message: "Graph unavailable" }, 500),
    });
    renderWorkspace({ search: SEARCH.networkLodgeFamily });

    expect(
      await screen.findByRole(
        "heading",
        { name: copy.network.states.error.title },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBe(IDS.lodge);
  });

  it("replaces a group map missing from the whole network with the overview and says so", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkMissingFocus });

    expect(await screen.findByText(copy.network.notices.focusMissing)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        urlState.updates.map(({ options, searchParams }) => ({
          focus: searchParams.get("networkFocus"),
          history: options.history,
        })),
      ).toContainEqual({ focus: null, history: "replace" }),
    );
  });

  it("opens the group map of a character picked in the search and selects the character", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await pickSearchResult({ name: CIRI.name, section: copy.networkSearch.characters });

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    await waitFor(() => expect(urlState.search.get("networkFocus")).toBe(IDS.witchers));
  });

  it("keeps the group map and the chosen character when the filters are reset", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await openGeraltOnGroupMap();

    await userEvent.click(
      within(screen.getByRole("group", { name: filtersCopy.activeLabel })).getByRole("button", {
        name: filtersCopy.clearAll,
      }),
    );

    expect(await screen.findByText(EXPECTED_TEXT.witchersCounter)).toBeInTheDocument();
    expect(urlState.search.get("categories")).toBeNull();
    expect(urlState.search.get("networkFocus")).toBe(IDS.witchers);
    expect(screen.getByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
  });

  it("resets the map to the whole network by group without deleting the saved layout", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamilyMajor });
    await openGroup(GROUPS.witchers);

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    expect(await screen.findByRole("button", { name: GROUPS.lodge })).toBeInTheDocument();
    expect(
      ["categories", "networkFocus", "networkRoles"].map((key) => urlState.search.get(key)),
    ).toEqual([null, null, null]);
    expect(fetchMock.mock.calls.map(([, init]) => init?.method ?? "GET")).not.toContain("DELETE");
  });

  it("sums up the network as characters, groups and linked pairs", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });

    const stats = await screen.findByRole("list", { name: copy.network.stats.label });

    expect(
      within(stats)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(EXPECTED_TEXT.networkStats);
  });

  it("keeps the network counters out of the page header", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("list", { name: copy.network.stats.label });

    expect(
      within(screen.getByRole("banner")).queryByRole("list", { name: copy.network.stats.label }),
    ).not.toBeInTheDocument();
  });

  it("says the counters follow the chosen filters while filters are active", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });

    expect(
      await screen.findByRole("list", { name: copy.network.stats.label }),
    ).toHaveAccessibleDescription(copy.network.stats.scope.filtered);
  });

  it("drops the counters and offers the filters reset once the filters empty the map", async () => {
    serve({ graph: networkEmptiedByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await screen.findByRole("heading", { name: copy.network.states.filtered.title });

    expect(screen.queryByRole("list", { name: copy.network.stats.label })).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: copy.network.states.filtered.action })[0],
    ).toBeInTheDocument();
  });

  it("drops the counters while the map is in full screen", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("list", { name: copy.network.stats.label });

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));

    await screen.findByRole("button", { name: copy.canvas.exitFullscreen });
    expect(screen.queryByRole("list", { name: copy.network.stats.label })).not.toBeInTheDocument();
  });

  it("offers a retry when the network fails to load", async () => {
    serve({
      graph: vi
        .fn<() => Promise<Response>>()
        .mockImplementationOnce(() => json({ message: "Graph unavailable" }, 404))
        .mockImplementation(() => json(GRAPHS.network)),
    });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("heading", { name: copy.network.states.error.title });

    await userEvent.click(screen.getByRole("button", { name: copy.network.states.error.retry }));

    expect(await screen.findByRole("button", { name: GROUPS.witchers })).toBeInTheDocument();
  });

  it("opens the family branch of a character chosen on a group map as a new history entry", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkAfterGenealogy });
    const details = await openGeraltOnGroupMap();

    await userEvent.click(
      within(details).getByRole("button", { name: copy.networkPanel.character.actions.tree }),
    );

    await waitFor(() =>
      expect(
        urlState.updates.map(({ options, searchParams }) => ({
          characterId: searchParams.get("characterId"),
          history: options.history,
          treeScope: searchParams.get("treeScope"),
          view: searchParams.get("view"),
        })),
      ).toContainEqual({ characterId: GERALT.id, history: "push", treeScope: null, view: "tree" }),
    );
  });

  it("links the notice of a network without links to the book's character list", async () => {
    serve({ graph: () => json(GRAPHS.networkGuilds) });
    renderWorkspace({ search: SEARCH.network });

    expect(
      await screen.findByRole("link", { name: copy.network.states.noLinks.action }),
    ).toHaveAttribute("href", `/books/${BOOK.id}?tab=characters&charactersView=list`);
  });

  it.each([
    { name: GROUPS.lodge, section: copy.networkSearch.groups },
    { name: CIRI.name, section: copy.networkSearch.characters },
  ])(
    "returns the focus to the closed search field once Escape closes the details of $name picked in it",
    async (result) => {
      serve({ graph: () => json(GRAPHS.network) });
      renderWorkspace({ search: SEARCH.network });
      await pickSearchResult(result);
      await screen.findByRole("complementary", { name: result.name });

      await userEvent.keyboard("{Escape}");

      const field = screen.getByRole("combobox", { name: copy.networkSearch.label });
      await waitFor(() => expect(field).toHaveFocus());
      expect(field).toHaveAttribute("aria-expanded", "false");
    },
  );

  it.each([
    { name: GROUPS.lodge, section: copy.networkSearch.groups },
    { name: CIRI.name, section: copy.networkSearch.characters },
  ])(
    "returns the focus to the closed search field once the close button closes the details of $name picked in it",
    async (result) => {
      serve({ graph: () => json(GRAPHS.network) });
      renderWorkspace({ search: SEARCH.network });
      await pickSearchResult(result);
      const details = await screen.findByRole("complementary", { name: result.name });

      await userEvent.click(within(details).getByRole("button", { name: copy.panel.close }));

      const field = screen.getByRole("combobox", { name: copy.networkSearch.label });
      await waitFor(() => expect(field).toHaveFocus());
      expect(field).toHaveAttribute("aria-expanded", "false");
    },
  );

  it("points the help button at the help panel while it is open", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    const opened = await openNetworkPanel(NETWORK_PANELS.help);

    expect(opened).toHaveAttribute("id", "graph-network-panel");
    expect(screen.getByRole("button", { name: NETWORK_PANELS.help.trigger })).toHaveAttribute(
      "aria-controls",
      "graph-network-panel",
    );
  });

  it("marks the header help button expanded while the network help is open", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const trigger = await screen.findByRole("button", { name: NETWORK_PANELS.help.trigger });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);

    await screen.findByRole("complementary", { name: NETWORK_PANELS.help.title });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", "graph-network-panel");
  });

  it("closes the network help from the header button that opened it", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const trigger = await screen.findByRole("button", { name: NETWORK_PANELS.help.trigger });
    await userEvent.click(trigger);
    await screen.findByRole("complementary", { name: NETWORK_PANELS.help.title });

    await userEvent.click(trigger);

    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: NETWORK_PANELS.help.title }),
      ).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("leaves the map help out of the network toolbar", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await screen.findByRole("button", { name: GROUPS.witchers });

    const banner = within(screen.getByRole("banner"));

    expect(screen.getAllByRole("button", { name: NETWORK_PANELS.help.trigger })).toEqual([
      banner.getByRole("button", { name: NETWORK_PANELS.help.trigger }),
    ]);
  });

  it("closes the network help once the map enters full screen", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openNetworkPanel(NETWORK_PANELS.help);

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));

    await screen.findByRole("button", { name: copy.canvas.exitFullscreen });
    expect(
      screen.queryByRole("complementary", { name: NETWORK_PANELS.help.title }),
    ).not.toBeInTheDocument();
  });

  it("keeps the network help closed after the map leaves the full screen it entered with the help open", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openNetworkPanel(NETWORK_PANELS.help);

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));
    await userEvent.click(await screen.findByRole("button", { name: copy.canvas.exitFullscreen }));

    expect(
      await screen.findByRole("button", { name: NETWORK_PANELS.help.trigger }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("complementary", { name: NETWORK_PANELS.help.title }),
    ).not.toBeInTheDocument();
  });

  it("opens the network filters as a dialog that explains what they show", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    const filters = await openFiltersPanel();

    expect(filters).toHaveAccessibleDescription(new RegExp(copy.networkControls.filters.lead));
  });

  it("writes the applied category to the URL in place of the current history entry", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.network });
    const filters = await openFiltersPanel();
    await checkFilter(filters, FILTER_OPTIONS.family);

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(
        urlState.updates.map(({ options, searchParams }) => ({
          categories: searchParams.get("categories"),
          history: options.history,
        })),
      ).toContainEqual({ categories: "family", history: "replace" }),
    );
  });

  it("keeps the network filters in the URL after a reset until it is applied", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkWitchersMajor });
    const filters = await openFiltersPanel();

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.reset }));

    expect(
      screen.getByRole("button", {
        hidden: true,
        name: translateFilters("triggerCount", { count: 2 }),
      }),
    ).toBeInTheDocument();
    expect(["networkGroups", "networkRoles"].map((key) => urlState.search.get(key))).toEqual([
      IDS.witchers,
      "major",
    ]);
  });

  it("drops the network filters from the URL once a reset is applied", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.networkWitchersMajor });
    const filters = await openFiltersPanel();

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.reset }));
    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(["networkGroups", "networkRoles"].map((key) => urlState.search.get(key))).toEqual([
        null,
        null,
      ]),
    );
    expect(urlState.search.get("view")).toBe("network");
  });

  it("keeps the group map and the chosen character once filters are applied", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.network });
    await openGeraltOnGroupMap();
    const filters = await openFiltersPanel();
    await checkFilter(filters, FILTER_OPTIONS.family);

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.apply }));

    expect(await screen.findByText(EXPECTED_TEXT.witchersFamilyCounter)).toBeInTheDocument();
    expect(urlState.search.get("networkFocus")).toBe(IDS.witchers);
    expect(screen.getByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
  });

  it("keeps the chosen group's details on the overview once filters are applied", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.network });
    await openGroupDetails(GROUPS.witchers);
    const filters = await openFiltersPanel();
    await checkFilter(filters, FILTER_OPTIONS.family);

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: GROUPS.lodge })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("complementary", { name: GROUPS.witchers })).toBeInTheDocument();
  });

  it("returns the focus to the filters button once the filters dialog closes", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    const filters = await openFiltersPanel();

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveFocus(),
    );
  });

  it("returns the focus to the filters button once Escape closes the filters dialog", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openFiltersPanel();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveFocus(),
    );
  });

  it("closes the help once the filters dialog opens over it", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openNetworkPanel(NETWORK_PANELS.help);

    await openFiltersPanel();

    expect(
      screen.getByRole("button", { hidden: true, name: NETWORK_PANELS.help.trigger }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("complementary", { hidden: true, name: NETWORK_PANELS.help.title }),
    ).not.toBeInTheDocument();
  });

  it("returns the focus to the filters button once the filters dialog opened over the help closes", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openNetworkPanel(NETWORK_PANELS.help);
    const filters = await openFiltersPanel();

    await userEvent.click(within(filters).getByRole("button", { name: filtersCopy.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveFocus(),
    );
  });

  it("opens the filters dialog from the filters button of a network the filters emptied", async () => {
    serve({ graph: networkEmptiedByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await screen.findByRole("heading", { name: copy.network.states.filtered.title });

    expect(await openFiltersPanel()).toBeInTheDocument();
  });

  it("announces a network the filters emptied in a single status", async () => {
    serve({ graph: networkEmptiedByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });
    await screen.findByRole("heading", { name: copy.network.states.filtered.title });

    const announcements = screen
      .getAllByRole("status")
      .filter((region) => region.textContent?.includes(EXPECTED_TEXT.filteredEmptyAnnouncement));

    expect(announcements).toHaveLength(1);
  });
});

describe("GraphWorkspaceShell network panels at different widths", () => {
  beforeEach(() => {
    serve({ graph: () => json(GRAPHS.network) });
  });

  it.each([NETWORK_PANELS.help])(
    "returns the focus to the $trigger button once its close button closes the panel at phone width",
    async (panel) => {
      vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
      renderWorkspace({ search: SEARCH.network });
      await userEvent.click(await screen.findByRole("button", { name: panel.trigger }));
      const opened = await screen.findByRole("dialog", { name: panel.title });

      await userEvent.click(within(opened).getByRole("button", { name: panel.close }));

      await waitFor(() =>
        expect(screen.getByRole("button", { name: panel.trigger })).toHaveFocus(),
      );
    },
  );

  it.each([NETWORK_PANELS.help])(
    "returns the focus to the $trigger button once Escape closes the panel at phone width",
    async (panel) => {
      vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
      renderWorkspace({ search: SEARCH.network });
      await userEvent.click(await screen.findByRole("button", { name: panel.trigger }));
      await screen.findByRole("dialog", { name: panel.title });

      await userEvent.keyboard("{Escape}");

      await waitFor(() =>
        expect(screen.getByRole("button", { name: panel.trigger })).toHaveFocus(),
      );
    },
  );

  it.each([NETWORK_PANELS.help])(
    "returns the focus to the $trigger button once its close button closes the panel at wide width",
    async (panel) => {
      vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
      renderWorkspace({ search: SEARCH.network });
      const opened = await openNetworkPanel(panel);

      await userEvent.click(within(opened).getByRole("button", { name: panel.close }));

      await waitFor(() =>
        expect(screen.getByRole("button", { name: panel.trigger })).toHaveFocus(),
      );
    },
  );

  it("returns the focus to the header help button once Escape closes the help at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.network });
    const help = await openNetworkPanel(NETWORK_PANELS.help);
    await waitFor(() =>
      expect(within(help).getByRole("button", { name: NETWORK_PANELS.help.close })).toHaveFocus(),
    );

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        within(screen.getByRole("banner")).getByRole("button", {
          name: NETWORK_PANELS.help.trigger,
        }),
      ).toHaveFocus(),
    );
  });
});

describe("GraphWorkspaceShell path view", () => {
  const TREE_SCENES = [
    {
      openPath: async () => {
        await userEvent.click(await screen.findByRole("button", { name: copy.pathEntry }));
      },
      scene: "family branch",
      search: SEARCH.treeTuned,
    },
    {
      openPath: async () => {
        await userEvent.click(await screen.findByRole("button", { name: copy.toolbar.more }));
        await userEvent.click(await screen.findByRole("menuitem", { name: copy.pathEntry }));
      },
      scene: "whole genealogy",
      search: SEARCH.genealogyTuned,
    },
  ] as const;

  it("validates both characters before it searches the path, and loads no graph", async () => {
    renderWorkspace({ search: SEARCH.path });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    const [first, second, last, ...rest] = requestedPathnames();
    expect([first, second]).toEqual(
      expect.arrayContaining([API.character(GERALT.id), API.character(CIRI.id)]),
    );
    expect([last, ...rest]).toEqual([API.path]);
    expect(getRequests(API.graph)).toEqual([]);
    expect(getRequests(API.summary)).toEqual([]);
  });

  it("searches the path across every relationship in the book's reading context", async () => {
    renderWorkspace({ search: SEARCH.path });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(requestParams(API.path)).toEqual([
      { contextBookId: BOOK.id, fromId: GERALT.id, mode: "all", toId: CIRI.id },
    ]);
  });

  it.each([
    {
      body: pathView({ searchLimited: true }),
      message: copy.path.limited,
      outcome: "stopped at its safety limit",
    },
    {
      body: pathView({ searchLimited: false }),
      message: copy.path.notFound.title,
      outcome: "finished without a route",
    },
    { body: pathView(), message: copy.path.unknown, outcome: "cannot confirm it finished" },
  ])("says when the search $outcome", async ({ body, message }) => {
    serve({ path: () => json(body) });
    renderWorkspace({ search: SEARCH.path });

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("titles the page with the path search alone and leaves the map help out", async () => {
    renderWorkspace({ search: SEARCH.path });
    await screen.findByText(copy.path.notFound.title);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.map((heading) => heading.textContent)).toEqual([copy.path.title]);
    expect(screen.queryByRole("button", { name: copy.help.trigger })).not.toBeInTheDocument();
  });

  it.each([
    { observer: WideWidthResizeObserver, role: "complementary", width: CONTAINER_WIDTH.wide },
    { observer: MediumWidthResizeObserver, role: "dialog", width: CONTAINER_WIDTH.medium },
    { observer: PhoneWidthResizeObserver, role: "dialog", width: CONTAINER_WIDTH.phone },
  ])("opens the path help as a $role at $width px", async ({ observer, role }) => {
    vi.stubGlobal("ResizeObserver", observer);
    renderWorkspace({ search: SEARCH.path });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.help.title }));

    const help = await screen.findByRole(role, { name: copy.path.help.title });
    expect(within(help).getByText(copy.path.help.steps.start.auto)).toBeInTheDocument();
  });

  it("offers the start card and searches nothing from a link without characters", async () => {
    renderWorkspace({ search: SEARCH.pathStart });

    expect(await screen.findByText(copy.path.start.title)).toBeInTheDocument();
    await waitFor(() => expect(getRequests(API.summary)).toHaveLength(1));
    expect(getRequests(API.path)).toEqual([]);
  });

  it("lands on the guided start of the default map from a link without characters", async () => {
    renderWorkspace({ search: SEARCH.pathStart });
    await screen.findByText(copy.path.start.title);
    expect(
      screen.queryByRole("heading", { name: copy.guided.start.title }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: copy.path.back }));

    expect(
      await screen.findByRole("heading", { name: copy.guided.start.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(Object.fromEntries(urlState.search)).toEqual({}));
  });

  it.each(TREE_SCENES)(
    "starts the path opened from the $scene toolbar at its central character",
    async ({ openPath, search }) => {
      stubTallScreen();
      serve({ graph: () => json({ ...FAMILY_TREE_WITH_SPOUSE, focusCharacterId: GERALT.id }) });
      renderWorkspace({ search });

      await openPath();

      const from = await screen.findByRole("combobox", { name: copy.path.from });
      await waitFor(() => expect(from).toHaveTextContent(GERALT.name));
      expect(screen.getByRole("combobox", { name: copy.path.to })).toHaveTextContent(
        messages.relationships.editor.picker.placeholder,
      );
      await waitFor(() =>
        expect(Object.fromEntries(urlState.search)).toEqual({
          ...Object.fromEntries(new URLSearchParams(search)),
          from: GERALT.id,
          path: "1",
        }),
      );
    },
  );

  it.each(TREE_SCENES)(
    "leaves only the $scene settings in the address once the path opened from it closes",
    async ({ openPath, search }) => {
      stubTallScreen();
      serve({ graph: () => json({ ...FAMILY_TREE_WITH_SPOUSE, focusCharacterId: GERALT.id }) });
      renderWorkspace({ search });
      await openPath();
      const back = await screen.findByRole("button", { name: copy.path.back });
      await waitFor(() => expect(urlState.search.get("path")).toBe("1"));

      await userEvent.click(back);

      await waitFor(() =>
        expect(Object.fromEntries(urlState.search)).toEqual(
          Object.fromEntries(new URLSearchParams(search)),
        ),
      );
    },
  );

  it("searches at once from a family tree link with both characters", async () => {
    renderWorkspace({ search: SEARCH.pathTree });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(requestParams(API.path)).toEqual([
      { contextBookId: BOOK.id, fromId: GERALT.id, mode: "all", toId: CIRI.id },
    ]);
  });

  it("keeps the central character of the tree when the path form gets another participant", async () => {
    renderWorkspace({ search: SEARCH.pathTree });
    await screen.findByText(copy.path.notFound.title);

    await userEvent.click(screen.getByRole("combobox", { name: copy.path.to }));
    await userEvent.click(await screen.findByRole("option", { name: endingWith(JASKIER.name) }));

    await waitFor(() => expect(urlState.search.get("to")).toBe(JASKIER.id));
    expect(urlState.search.get("characterId")).toBe(YENNEFER.id);
  });

  it("shows no network counters while a path over the network is open", async () => {
    serve({ graph: () => json(GRAPHS.networkLinked) });
    renderWorkspace({ search: SEARCH.pathNetwork });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.network.stats.label })).not.toBeInTheDocument();
    expect(screen.queryByText(copy.network.stats.characters)).not.toBeInTheDocument();
  });

  it("keeps the group map in the address while a path from it is open", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });

    await openPathFromGeraltDetails();

    expect(urlState.search.get("networkFocus")).toBe(IDS.witchers);
  });

  it("waits for the search button before it looks for a path opened from a group map", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openPathFromGeraltDetails();
    await userEvent.click(screen.getByRole("combobox", { name: copy.path.to }));
    await userEvent.click(await screen.findByRole("option", { name: endingWith(CIRI.name) }));
    const run = screen.getByRole("button", { name: copy.path.run });
    await waitFor(() => expect(run).toBeEnabled());
    expect(getRequests(API.path)).toEqual([]);

    await userEvent.click(run);

    await waitFor(() =>
      expect(requestParams(API.path)).toEqual([
        { contextBookId: BOOK.id, fromId: GERALT.id, mode: "all", toId: CIRI.id },
      ]),
    );
  });

  it("returns from a path to the group map with the character's details", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openPathFromGeraltDetails();

    await userEvent.click(screen.getByRole("button", { name: copy.path.back }));

    expect(await screen.findByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        networkFocus: IDS.witchers,
        view: "network",
      }),
    );
  });

  it("returns the focus to the path button in the details once a path from a group map closes", async () => {
    serve({ graph: () => json(GRAPHS.network) });
    renderWorkspace({ search: SEARCH.network });
    await openPathFromGeraltDetails();

    await userEvent.click(screen.getByRole("button", { name: copy.path.back }));

    await screen.findByRole("complementary", { name: GERALT.name });
    await waitFor(() =>
      expect(
        within(screen.getByRole("complementary", { name: GERALT.name })).getByRole("button", {
          name: copy.networkPanel.character.actions.path,
        }),
      ).toHaveFocus(),
    );
  });

  it("searches at once from a network link with both characters", async () => {
    renderWorkspace({ search: SEARCH.pathNetwork });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(requestParams(API.path)).toEqual([
      { contextBookId: BOOK.id, fromId: GERALT.id, mode: "all", toId: CIRI.id },
    ]);
  });

  it("waits for the search button after the characters of a network link are swapped", async () => {
    renderWorkspace({ search: SEARCH.pathNetwork });
    await screen.findByText(copy.path.notFound.title);

    await userEvent.click(screen.getByRole("button", { name: copy.path.swap }));

    await waitFor(() => expect(urlState.search.get("from")).toBe(CIRI.id));
    expect(screen.queryByText(copy.path.loading)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.path.notFound.title)).not.toBeInTheDocument();
    expect(getRequests(API.path)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: copy.path.run }));

    await waitFor(() =>
      expect(requestParams(API.path)).toEqual([
        { contextBookId: BOOK.id, fromId: GERALT.id, mode: "all", toId: CIRI.id },
        { contextBookId: BOOK.id, fromId: CIRI.id, mode: "all", toId: GERALT.id },
      ]),
    );
  });
});

describe("GraphWorkspaceShell details and full screen", () => {
  beforeEach(() => {
    canvasMounts.count = 0;
  });

  it("keeps one canvas and one graph request through details and full screen", async () => {
    renderWorkspace({ search: SEARCH.person });

    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));
    await userEvent.click(await screen.findByRole("button", { name: copy.canvas.exitFullscreen }));
    await screen.findByRole("button", { name: copy.canvas.enterFullscreen });

    expect(canvasMounts.count).toBe(1);
    expect(getRequests(API.graph)).toHaveLength(1);
  });

  it("closes only the details on the first Escape and refocuses their opener", async () => {
    renderWorkspace({ search: SEARCH.person });
    const trigger = await screen.findByRole("button", { name: CIRI.name });
    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));
    await userEvent.click(trigger);
    await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("complementary", { name: CIRI.name })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.canvas.exitFullscreen })).toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("leaves full screen on the Escape after the details are closed", async () => {
    renderWorkspace({ search: SEARCH.person });
    const trigger = await screen.findByRole("button", { name: CIRI.name });
    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));
    await userEvent.click(trigger);
    await screen.findByRole("complementary", { name: CIRI.name });
    await userEvent.keyboard("{Escape}");

    await userEvent.keyboard("{Escape}");

    expect(
      await screen.findByRole("button", { name: copy.canvas.enterFullscreen }),
    ).toBeInTheDocument();
  });
});

describe("GraphWorkspaceShell details at different widths", () => {
  it("shows the details inline, named after the character, at the default width", async () => {
    renderWorkspace({ search: SEARCH.person });

    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the details as a dialog instead of an inline panel at phone width", async () => {
    vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
    renderWorkspace({ search: SEARCH.person });

    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));

    expect(await screen.findByRole("dialog", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: CIRI.name })).not.toBeInTheDocument();
  });

  it("opens no dialog at phone width until a character is chosen", async () => {
    vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
    renderWorkspace({ search: SEARCH.person });

    await screen.findByRole("button", { name: CIRI.name });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens no details at the default width until a character is chosen", async () => {
    renderWorkspace({ search: SEARCH.person });
    const geralt = await screen.findByRole("button", { name: GERALT.name });

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    await userEvent.click(geralt);

    expect(await screen.findByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
  });

  it("opens the central character's overview at wide width without taking focus", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.person });

    expect(await screen.findByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.panel.close })).not.toHaveFocus();
  });
});

describe("GraphWorkspaceShell details panel at wide width", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
  });

  it("returns from a chosen character to the central character's overview", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.click(screen.getByRole("button", { name: canvasPane.label }));

    expect(await screen.findByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: CIRI.name })).not.toBeInTheDocument();
  });

  it("keeps closed details closed until a character is chosen again", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await userEvent.click(screen.getByRole("button", { name: copy.panel.close }));

    await userEvent.click(screen.getByRole("button", { name: canvasPane.label }));

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: CIRI.name }));

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
  });

  it("closes the details on Escape without falling back to the overview", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("closes the overview that opened by itself on Escape and moves focus to the map status", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    const status = screen.getByText(EXPECTED_TEXT.peopleCounter, ANNOUNCED_ONLY);
    await waitFor(() => expect(status).toHaveFocus());
  });
});

describe("GraphWorkspaceShell person filters panel at wide width", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
  });

  it("opens the filters as a described dialog and marks the filters button expanded", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    const panel = await openFiltersPanel();

    expect(panel).toHaveAccessibleDescription(copy.help.filters);
    expect(
      screen.getByRole("button", { hidden: true, name: LABELS.filtersTrigger }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps the chosen character's details mounted behind the filters dialog", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    await openFiltersPanel();

    expect(
      screen.getByRole("complementary", { hidden: true, name: CIRI.name }),
    ).toBeInTheDocument();
  });

  it("closes the filters dialog from its close button and returns the focus to the filters button", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    const panel = await openFiltersPanel();

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.close }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
    const trigger = await screen.findByRole("button", { name: LABELS.filtersTrigger });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("closes only the filters dialog on Escape and keeps the chosen character", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await openFiltersPanel();

    await userEvent.keyboard("{Escape}");

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
  });

  it("returns the focus to the filters button when Escape closes the filters dialog", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await openFiltersPanel();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: LABELS.filtersTrigger })).toHaveFocus(),
    );
  });

  it("commits the checked category to the URL once the filters are applied", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.romantic);

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(Object.fromEntries(urlState.search)).toEqual({
        categories: "romantic",
        characterId: GERALT.id,
      }),
    );
  });

  it("closes the filters dialog on apply and returns the focus to the filters button", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.romantic);

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
    const trigger = await screen.findByRole("button", { name: LABELS.filtersTrigger });
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("keeps the details of a character the applied category still shows", async () => {
    serve({
      graph: (url) =>
        json(url.searchParams.has("categories") ? GRAPHS.personRomantic : GRAPHS.person),
    });
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: YENNEFER.name }));
    await screen.findByRole("complementary", { name: YENNEFER.name });
    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.romantic);

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    await waitFor(() => expect(getRequests(API.graph)).toHaveLength(2));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: CIRI.name })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
  });

  it("drops the details of a character the applied type hides and shows the center overview instead", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    const panel = await openFiltersPanel();
    await checkFilter(panel, FILTER_OPTIONS.partners);

    await userEvent.click(within(panel).getByRole("button", { name: filtersCopy.apply }));

    expect(await screen.findByRole("complementary", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: CIRI.name })).not.toBeInTheDocument();
  });
});

describe("GraphWorkspaceShell person help panel at wide width", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
  });

  it("replaces the chosen character's details with the help panel and marks its button expanded", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });

    const help = await openHelpPanel();

    expect(screen.getAllByRole("complementary")).toEqual([help]);
    const trigger = screen.getByRole("button", { name: copy.help.trigger });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", help.id);
  });

  it("brings the same character's details back and focuses the help button once the help closes", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    const help = await openHelpPanel();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("brings the same character's details back and focuses the help button once Escape closes the help", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await openHelpPanel();

    await userEvent.keyboard("{Escape}");

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("focuses the help button as its close button closes the help, before any animation frame", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    const help = await openHelpPanel();
    vi.stubGlobal("requestAnimationFrame", vi.fn());

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus();
  });

  it("focuses the help button as Escape closes the help, before any animation frame", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    expect(screen.getByRole("button", { name: copy.help.trigger })).not.toHaveFocus();

    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus();
  });

  it("brings the same character's details back once the header button closes the help", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: copy.help.trigger }));

    expect(await screen.findByRole("complementary", { name: CIRI.name })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("closes the help and opens the details of a character clicked on the map", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: CIRI.name }));
    await screen.findByRole("complementary", { name: CIRI.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: YENNEFER.name }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("closes the help on a map reset", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    await screen.findByRole("heading", { name: copy.guided.start.title });
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("keeps the help closed after the map leaves the full screen it entered with the help open", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.enterFullscreen }));
    await userEvent.click(await screen.findByRole("button", { name: copy.canvas.exitFullscreen }));

    expect(await screen.findByRole("button", { name: copy.help.trigger })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("keeps the help closed after the path opened from the toolbar with the help open closes", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: copy.pathEntry }));
    await userEvent.click(await screen.findByRole("button", { name: copy.path.back }));

    expect(await screen.findByRole("button", { name: copy.help.trigger })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("keeps the help open when Escape closes the filters dialog over it", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();
    await openFiltersPanel();

    await userEvent.keyboard("{Escape}");

    expect(await screen.findByRole("complementary", { name: copy.help.title })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: filtersCopy.title })).not.toBeInTheDocument(),
    );
  });

  it("returns the focus to the filters button when Escape closes the filters dialog over the help", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });
    await openHelpPanel();
    await openFiltersPanel();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: LABELS.filtersTrigger })).toHaveFocus(),
    );
  });

  it("offers the map help only from the header button in the person view", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("complementary", { name: GERALT.name });

    const [headerHelp, ...otherHelp] = screen.getAllByRole("button", { name: copy.help.trigger });

    expect(otherHelp).toEqual([]);
    expect(headerHelp).not.toHaveAttribute("aria-haspopup");
  });
});

describe("GraphWorkspaceShell person legend at wide width", () => {
  const { family, romantic } = messages.relationships.categories;
  const hoverCiri = `${canvasPointer.hover} ${CIRI.name}`;

  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
  });

  it("lists only the line kinds drawn for the character under the pointer", async () => {
    renderWorkspace({ search: SEARCH.person });
    await screen.findByRole("list", { name: copy.legend.title });
    expect(legendEntries()).toEqual([family, romantic]);

    await userEvent.click(screen.getByRole("button", { name: hoverCiri }));

    expect(legendEntries()).toEqual([family]);
  });

  it("lists every drawn line kind again once the pointer leaves the map", async () => {
    renderWorkspace({ search: SEARCH.person });
    await userEvent.click(await screen.findByRole("button", { name: hoverCiri }));
    expect(legendEntries()).toEqual([family]);

    await userEvent.click(screen.getByRole("button", { name: canvasPointer.leave }));

    await waitFor(() => expect(legendEntries()).toEqual([family, romantic]));
  });
});

describe("GraphWorkspaceShell person start help", () => {
  it("opens the help inline beside the start card and its single field at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace();
    await screen.findByRole("region", { name: copy.guided.start.title });

    await openHelpPanel();

    const card = screen.getByRole("region", { name: copy.guided.start.title });
    expect(within(card).getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    { observer: MediumWidthResizeObserver, width: CONTAINER_WIDTH.medium },
    { observer: PhoneWidthResizeObserver, width: CONTAINER_WIDTH.phone },
  ])("opens the help as a dialog over the start card at $width px", async ({ observer }) => {
    vi.stubGlobal("ResizeObserver", observer);
    renderWorkspace();
    await screen.findByRole("region", { name: copy.guided.start.title });

    await openHelpDialog();

    expect(
      screen.queryByRole("complementary", { hidden: true, name: copy.help.title }),
    ).not.toBeInTheDocument();
    const card = screen.getByRole("region", { hidden: true, name: copy.guided.start.title });
    expect(
      within(card).getByRole("combobox", { hidden: true, name: copy.picker.label }),
    ).toBeInTheDocument();
  });

  it("returns the focus to the help button once the inline start help closes at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace();
    await screen.findByRole("region", { name: copy.guided.start.title });
    const help = await openHelpPanel();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("returns the focus to the help button once the start help dialog closes at phone width", async () => {
    vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
    renderWorkspace();
    await screen.findByRole("region", { name: copy.guided.start.title });
    const help = await openHelpDialog();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });
});

describe("GraphWorkspaceShell tree help", () => {
  it("opens the help inline beside the tree start card and its single field at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });

    await openHelpPanel();

    const card = screen.getByRole("region", { name: copy.guided.start.title });
    expect(within(card).getByRole("combobox", { name: copy.picker.label })).toBeInTheDocument();
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains the family tree steps in the tree start help at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });

    const help = await openHelpPanel();

    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(EXPECTED_TEXT.treeHelpHeadings);
  });

  it.each([
    { observer: MediumWidthResizeObserver, width: CONTAINER_WIDTH.medium },
    { observer: PhoneWidthResizeObserver, width: CONTAINER_WIDTH.phone },
  ])("opens the tree start help as a dialog of tree steps at $width px", async ({ observer }) => {
    vi.stubGlobal("ResizeObserver", observer);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });

    const help = await openHelpDialog();

    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(EXPECTED_TEXT.treeHelpHeadings);
    expect(
      screen.queryByRole("complementary", { hidden: true, name: copy.help.title }),
    ).not.toBeInTheDocument();
  });

  it("returns the focus to the help button once the inline tree start help closes at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });
    const help = await openHelpPanel();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("closes the inline tree start help on Escape and returns the focus to the help button", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });
    await openHelpPanel();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("returns the focus to the help button once the tree start help dialog closes at phone width", async () => {
    vi.stubGlobal("ResizeObserver", PhoneWidthResizeObserver);
    renderWorkspace({ search: SEARCH.treeStart });
    await screen.findByRole("region", { name: copy.guided.start.title });
    const help = await openHelpDialog();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("replaces a relative's details with the help panel at wide width", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await userEvent.click(await screen.findByRole("button", { name: YENNEFER.name }));
    await screen.findByRole("complementary", { name: YENNEFER.name });

    const help = await openHelpPanel();

    expect(screen.getAllByRole("complementary")).toEqual([help]);
  });

  it("brings the same relative's details back and focuses the help button once the tree help closes", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await userEvent.click(await screen.findByRole("button", { name: YENNEFER.name }));
    await screen.findByRole("complementary", { name: YENNEFER.name });
    const help = await openHelpPanel();

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
  });

  it("closes the tree help and opens the details of a relative clicked on the tree", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    serve({ graph: () => json(FAMILY_TREE) });
    renderWorkspace({ search: SEARCH.tree });
    await screen.findByRole("button", { name: YENNEFER.name });
    await openHelpPanel();

    await userEvent.click(screen.getByRole("button", { name: YENNEFER.name }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });

  it("closes the whole genealogy help on Escape and returns the focus to the help button", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace({ search: SEARCH.genealogy });
    await openHelpPanel();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.help.trigger })).toHaveFocus(),
    );
    expect(screen.queryByRole("complementary", { name: copy.help.title })).not.toBeInTheDocument();
  });
});

describe("GraphWorkspaceShell focus", () => {
  it("moves focus to the map status once the chosen character's graph loads", async () => {
    renderWorkspace();

    await chooseGeraltFromStartField();

    const status = await screen.findByText(EXPECTED_TEXT.peopleCounter, ANNOUNCED_ONLY);
    await waitFor(() => expect(status).toHaveFocus());
  });

  it("keeps focus on the map status when the wide overview opens by itself", async () => {
    vi.stubGlobal("ResizeObserver", WideWidthResizeObserver);
    renderWorkspace();

    await chooseGeraltFromStartField();
    await screen.findByRole("complementary", { name: GERALT.name });

    const status = screen.getByText(EXPECTED_TEXT.peopleCounter, ANNOUNCED_ONLY);
    await waitFor(() => expect(status).toHaveFocus());
  });

  it("moves focus to the next chip when an active filter is removed", async () => {
    renderWorkspace({ search: SEARCH.personSocialFriends });

    const friendChip = await screen.findByRole("button", { name: LABELS.friendChip });

    await userEvent.click(screen.getByRole("button", { name: LABELS.socialChip }));

    await waitFor(() => expect(friendChip).toHaveFocus());
  });

  it("moves focus to the filters button when the last active filter is removed", async () => {
    renderWorkspace({ search: SEARCH.personSocialFriends });
    await userEvent.click(await screen.findByRole("button", { name: LABELS.socialChip }));

    await userEvent.click(await screen.findByRole("button", { name: LABELS.friendChip }));

    const filtersButton = await screen.findByRole("button", { name: filtersCopy.trigger });
    await waitFor(() => expect(filtersButton).toHaveFocus());
  });

  it("moves focus to the map filters button when the last network filter is removed", async () => {
    serve({ graph: networkByFilters });
    renderWorkspace({ search: SEARCH.networkFamily });

    await userEvent.click(await screen.findByRole("button", { name: LABELS.familyChip }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: filtersCopy.trigger })).toHaveFocus(),
    );
  });
});
