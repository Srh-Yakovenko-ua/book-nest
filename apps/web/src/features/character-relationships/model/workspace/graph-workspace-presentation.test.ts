import type {
  BookFamilyTreeView,
  CharacterGraphClusterView,
  CharacterGraphHiddenContentView,
  CharacterGraphView,
  FamilyTreeGraphView,
  FamilyTreeLineageView,
  Nullable,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GenealogyExpansion } from "./graph-genealogy-scene";
import type { NetworkScene } from "./graph-network-scene";
import type { NetworkGroupsAvailability } from "./graph-network-scope";
import type { PersonExpansion } from "./graph-person-scene";
import type { TreeOptions } from "./graph-tree-scene";
import type {
  GraphNetworkFilters,
  GraphWorkspaceParams,
  GraphWorkspaceView,
} from "./graph-workspace-params";
import type {
  GraphPresentationEmpty,
  GraphPresentationNotice,
} from "./graph-workspace-presentation";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "./graph-genealogy-scene";
import { EMPTY_PERSON_EXPANSION, withPersonBranch } from "./graph-person-scene";
import { TREE_SCENE } from "./graph-tree-scene";
import { buildGraphWorkspacePresentation } from "./graph-workspace-presentation";

const CHARACTER = {
  ciri: "c1c1c1c1-0000-4000-8000-000000000001",
  geralt: "9e9e9e9e-0000-4000-8000-000000000002",
  strangerFirst: "a4a4a4a4-0000-4000-8000-000000000001",
  strangerSecond: "a4a4a4a4-0000-4000-8000-000000000002",
  yennefer: "e1e1e1e1-0000-4000-8000-000000000003",
} as const;

const GROUP = {
  shouting: "F1F1F1F1-0000-4000-8000-00000000000A",
} as const;

const RELATIONSHIP = {
  ciriToGeralt: "e2e2e2e2-0000-4000-8000-000000000002",
  ciriToStranger: "e6e6e6e6-0000-4000-8000-000000000006",
  ciriToYennefer: "e5e5e5e5-0000-4000-8000-000000000005",
  geraltToCiri: "e1e1e1e1-0000-4000-8000-000000000001",
  geraltToYennefer: "e3e3e3e3-0000-4000-8000-000000000003",
  strangers: "e4e4e4e4-0000-4000-8000-000000000004",
  yenneferToStranger: "e7e7e7e7-0000-4000-8000-000000000007",
} as const;

const DEFAULT_PARAMS: GraphWorkspaceParams = {
  categories: [],
  characterId: null,
  depth: 1,
  from: null,
  lines: "primary",
  networkFocus: null,
  networkGroup: null,
  networkGroups: [],
  networkRoles: [],
  path: false,
  personMode: "map",
  to: null,
  treeDown: 2,
  treeLinks: ["marriages", "siblings", "guardians", "distant"],
  treeScope: "branch",
  treeUp: 2,
  types: [],
  view: "person",
};

const PERSON_PARAMS: GraphWorkspaceParams = { ...DEFAULT_PARAMS, characterId: CHARACTER.geralt };

const NETWORK_PARAMS: GraphWorkspaceParams = { ...DEFAULT_PARAMS, view: "network" };

const PERSON_GRAPH = makeRelationshipGraph({
  edges: [
    makeRelationshipGraphEdge({
      id: RELATIONSHIP.geraltToCiri,
      source: CHARACTER.geralt,
      target: CHARACTER.ciri,
    }),
    makeRelationshipGraphEdge({
      id: RELATIONSHIP.ciriToGeralt,
      source: CHARACTER.ciri,
      target: CHARACTER.geralt,
    }),
    makeRelationshipGraphEdge({
      id: RELATIONSHIP.geraltToYennefer,
      source: CHARACTER.geralt,
      target: CHARACTER.yennefer,
    }),
    makeRelationshipGraphEdge({
      id: RELATIONSHIP.strangers,
      source: CHARACTER.strangerFirst,
      target: CHARACTER.strangerSecond,
    }),
  ],
  nodes: Object.values(CHARACTER).map((id) => makeRelationshipGraphNode({ id })),
});

const LONE_GRAPH = makeRelationshipGraph({
  edges: [],
  nodes: [makeRelationshipGraphNode({ id: CHARACTER.geralt })],
});

const OVERVIEW_GRAPH = makeGroupedGraph({
  links: [
    ["g01-01", "g02-01"],
    ["g02-01", "g01-01"],
    ["g01-01", "g03-01"],
  ],
  memberIds: numbered("g", 1, 14).map((groupId) => `${groupId}-01`),
});

const FOCUS_PARTNER_IDS = [
  ...numbered("north-", 2, 14),
  ...numbered("s", 1, 11).map((groupId) => `${groupId}-01`),
];

const FOCUS_GRAPH = makeGroupedGraph({
  links: FOCUS_PARTNER_IDS.map((id): [string, string] => ["north-01", id]),
  memberIds: ["north-01", ...FOCUS_PARTNER_IDS],
});

const GROUP_ISLANDS_GRAPH = makeGroupedGraph({
  links: [["north-01", "north-02"]],
  memberIds: ["north-01", "north-02", "south-01"],
});

const SHARED_NEIGHBOUR_GRAPH = makeGroupedGraph({
  links: [
    ["north-01", "south-01"],
    ["north-02", "south-01"],
  ],
  memberIds: ["north-01", "north-02", "south-01"],
});

const FILTERABLE_GRAPH = makeRelationshipGraph({
  clusters: [
    { groupType: "family", id: "north", kind: "group", name: "Kaer Morhen", size: 2 },
    { groupType: "family", id: "south", kind: "group", name: "Vengerberg", size: 1 },
  ],
  edges: [
    makeRelationshipGraphEdge({
      id: "edge:north-01:south-01",
      source: "north-01",
      target: "south-01",
    }),
    makeRelationshipGraphEdge({
      id: "edge:north-02:south-01",
      source: "north-02",
      target: "south-01",
    }),
    makeRelationshipGraphEdge({
      id: "edge:north-01:stray-01",
      source: "north-01",
      target: "stray-01",
    }),
  ],
  nodes: [
    makeRelationshipGraphNode({ clusterId: "north", id: "north-01", importance: "central" }),
    makeRelationshipGraphNode({ clusterId: "north", id: "north-02", importance: "major" }),
    makeRelationshipGraphNode({ clusterId: "south", id: "south-01", importance: "major" }),
    makeRelationshipGraphNode({ clusterId: null, id: "stray-01", importance: null }),
  ],
});

const KIN = {
  child: "d1d1d1d1-0000-4000-8000-000000000001",
  parent: "d1d1d1d1-0000-4000-8000-000000000002",
  root: "d1d1d1d1-0000-4000-8000-000000000003",
  spouse: "d1d1d1d1-0000-4000-8000-000000000004",
} as const;

const KIN_EDGE = {
  child: makeRelationshipGraphEdge({
    id: "d2d2d2d2-0000-4000-8000-000000000001",
    source: KIN.root,
    target: KIN.child,
    type: "biological_parent_of",
  }),
  guardian: makeRelationshipGraphEdge({
    id: "d2d2d2d2-0000-4000-8000-000000000002",
    source: KIN.parent,
    target: KIN.root,
    type: "guardian_of",
  }),
  parent: makeRelationshipGraphEdge({
    id: "d2d2d2d2-0000-4000-8000-000000000003",
    source: KIN.parent,
    target: KIN.root,
    type: "biological_parent_of",
  }),
  parentOfChild: makeRelationshipGraphEdge({
    id: "d2d2d2d2-0000-4000-8000-000000000005",
    source: KIN.parent,
    target: KIN.child,
    type: "biological_parent_of",
  }),
  spouse: makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "d2d2d2d2-0000-4000-8000-000000000004",
    source: KIN.root,
    target: KIN.spouse,
    type: "spouse_of",
  }),
};

const KIN_LINK = {
  child: {
    childId: KIN.child,
    kind: "biological",
    parentId: KIN.root,
    relationshipId: KIN_EDGE.child.id,
  },
  parent: {
    childId: KIN.root,
    kind: "biological",
    parentId: KIN.parent,
    relationshipId: KIN_EDGE.parent.id,
  },
  parentOfChild: {
    childId: KIN.child,
    kind: "biological",
    parentId: KIN.parent,
    relationshipId: KIN_EDGE.parentOfChild.id,
  },
} satisfies Record<string, FamilyTreeLineageView>;

const LINE = {
  child: "b5b5b5b5-0000-4000-8000-000000000002",
  founder: "b5b5b5b5-0000-4000-8000-000000000001",
  grandchild: "b5b5b5b5-0000-4000-8000-000000000003",
  spouse: "b5b5b5b5-0000-4000-8000-000000000004",
} as const;

const OUTSIDER = {
  child: "c5c5c5c5-0000-4000-8000-000000000002",
  parent: "c5c5c5c5-0000-4000-8000-000000000001",
} as const;

const LINE_EDGE = {
  child: makeRelationshipGraphEdge({
    id: "b6b6b6b6-0000-4000-8000-000000000001",
    source: LINE.founder,
    target: LINE.child,
    type: "biological_parent_of",
  }),
  grandchild: makeRelationshipGraphEdge({
    id: "b6b6b6b6-0000-4000-8000-000000000002",
    source: LINE.child,
    target: LINE.grandchild,
    type: "biological_parent_of",
  }),
  guardian: makeRelationshipGraphEdge({
    id: "b6b6b6b6-0000-4000-8000-000000000003",
    source: LINE.founder,
    target: LINE.child,
    type: "guardian_of",
  }),
  outsider: makeRelationshipGraphEdge({
    id: "b6b6b6b6-0000-4000-8000-000000000004",
    source: OUTSIDER.parent,
    target: OUTSIDER.child,
    type: "biological_parent_of",
  }),
  spouse: makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "b6b6b6b6-0000-4000-8000-000000000005",
    source: LINE.child,
    target: LINE.spouse,
    type: "spouse_of",
  }),
};

const LINE_LINK = {
  child: {
    childId: LINE.child,
    kind: "biological",
    parentId: LINE.founder,
    relationshipId: LINE_EDGE.child.id,
  },
  grandchild: {
    childId: LINE.grandchild,
    kind: "biological",
    parentId: LINE.child,
    relationshipId: LINE_EDGE.grandchild.id,
  },
  outsider: {
    childId: OUTSIDER.child,
    kind: "biological",
    parentId: OUTSIDER.parent,
    relationshipId: LINE_EDGE.outsider.id,
  },
} satisfies Record<string, FamilyTreeLineageView>;

describe("buildGraphWorkspacePresentation", () => {
  it("counts the characters, raw relationships and character pairs of the person view", () => {
    const presentation = presentationFor({ graph: PERSON_GRAPH, params: PERSON_PARAMS });

    expect(presentation?.counters).toEqual({
      edges: 3,
      kind: "person",
      neighbors: 2,
      nodes: 3,
      pairs: 2,
    });
  });

  it("counts a direct neighbour linked to the root twice once and skips the second hop", () => {
    const graph = makeRelationshipGraph({
      edges: [
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.geraltToCiri,
          source: CHARACTER.geralt,
          target: CHARACTER.ciri,
        }),
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.ciriToGeralt,
          source: CHARACTER.ciri,
          target: CHARACTER.geralt,
        }),
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.ciriToYennefer,
          source: CHARACTER.ciri,
          target: CHARACTER.yennefer,
        }),
      ],
      nodes: [CHARACTER.geralt, CHARACTER.ciri, CHARACTER.yennefer].map((id) =>
        makeRelationshipGraphNode({ id }),
      ),
    });

    const presentation = presentationFor({ graph, params: { ...PERSON_PARAMS, depth: 2 } });

    expect(presentation?.counters).toEqual({
      edges: 3,
      kind: "person",
      neighbors: 1,
      nodes: 3,
      pairs: 2,
    });
  });

  it("places the person root at hop 0 and its direct neighbours at hop 1", () => {
    const characters = presentationFor({ graph: PERSON_GRAPH, params: PERSON_PARAMS })?.characters;

    expect({
      ciri: characters?.get(CHARACTER.ciri)?.hop,
      geralt: characters?.get(CHARACTER.geralt)?.hop,
      yennefer: characters?.get(CHARACTER.yennefer)?.hop,
    }).toEqual({ ciri: 1, geralt: 0, yennefer: 1 });
  });

  it("offers no collapse on either neighbour when the character they share stays reachable through the other", () => {
    const graph = makeRelationshipGraph({
      edges: [
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.geraltToCiri,
          source: CHARACTER.geralt,
          target: CHARACTER.ciri,
        }),
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.geraltToYennefer,
          source: CHARACTER.geralt,
          target: CHARACTER.yennefer,
        }),
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.ciriToStranger,
          source: CHARACTER.ciri,
          target: CHARACTER.strangerFirst,
        }),
        makeRelationshipGraphEdge({
          id: RELATIONSHIP.yenneferToStranger,
          source: CHARACTER.yennefer,
          target: CHARACTER.strangerFirst,
        }),
      ],
      nodes: [
        makeRelationshipGraphNode({ id: CHARACTER.geralt }),
        makeRelationshipGraphNode({ id: CHARACTER.ciri, importance: "major" }),
        makeRelationshipGraphNode({ id: CHARACTER.yennefer, importance: "central" }),
        makeRelationshipGraphNode({ id: CHARACTER.strangerFirst }),
      ],
    });

    const presentation = presentationFor({ graph, params: { ...PERSON_PARAMS, depth: 2 } });

    expect({
      ciri: presentation?.characters.get(CHARACTER.ciri),
      yennefer: presentation?.characters.get(CHARACTER.yennefer),
    }).toMatchObject({
      ciri: { branchSize: 0, canCollapse: false, canExpand: false },
      yennefer: { branchSize: 0, canCollapse: false, canExpand: false },
    });
  });

  it.each(["primary", "all"] as const)(
    "counts the same characters, relationships and pairs with %s lines drawn",
    (lines) => {
      const presentation = presentationFor({
        graph: PERSON_GRAPH,
        params: { ...PERSON_PARAMS, lines },
      });

      expect(presentation?.counters).toEqual({
        edges: 3,
        kind: "person",
        neighbors: 2,
        nodes: 3,
        pairs: 2,
      });
    },
  );

  it("leaves the hop of network characters unset", () => {
    const presentation = presentationFor({
      graph: FOCUS_GRAPH,
      networkFocus: "north",
      params: NETWORK_PARAMS,
    });
    const hops = [...(presentation?.characters.values() ?? [])].map((character) => character.hop);

    expect(hops).toEqual(Array.from({ length: 14 }, () => null));
  });

  it("draws groups without characters or character pairs in the network overview", () => {
    const presentation = presentationFor({ graph: OVERVIEW_GRAPH, params: NETWORK_PARAMS });

    expect({
      characters: presentation?.characters.size,
      clusters: presentation?.clusters.size,
      connections: presentation?.connections,
      edges: presentation?.edges,
    }).toEqual({ characters: 0, clusters: 14, connections: [], edges: [] });
  });

  it("counts every received character, group, pair and relation of the network overview", () => {
    const presentation = presentationFor({ graph: OVERVIEW_GRAPH, params: NETWORK_PARAMS });

    expect(presentation?.counters).toEqual({
      characters: 14,
      groups: 14,
      kind: "networkOverview",
      pairs: 2,
      relations: 3,
    });
  });

  it("counts relation records and character pairs of each group link separately", () => {
    const presentation = presentationFor({ graph: OVERVIEW_GRAPH, params: NETWORK_PARAMS });
    const aggregates = presentation?.aggregates.map(({ edgeCount, id, pairCount }) => ({
      edgeCount,
      id,
      pairCount,
    }));

    expect(aggregates).toEqual([
      { edgeCount: 2, id: "aggregate:cluster:group:g01:cluster:group:g02", pairCount: 1 },
      { edgeCount: 1, id: "aggregate:cluster:group:g01:cluster:group:g03", pairCount: 1 },
    ]);
  });

  it("counts every member of the focused group and the groups it links to", () => {
    const presentation = presentationFor({
      graph: FOCUS_GRAPH,
      networkFocus: "north",
      params: NETWORK_PARAMS,
    });

    expect(presentation?.counters).toEqual({
      kind: "networkFocus",
      members: 14,
      neighborGroups: 11,
    });
  });

  it("places every member and neighbour group of the focused group", () => {
    const presentation = presentationFor({
      graph: FOCUS_GRAPH,
      networkFocus: "north",
      params: NETWORK_PARAMS,
    });

    expect([...(presentation?.positions.keys() ?? [])].sort()).toEqual([
      ...numbered("cluster:group:s", 1, 11),
      ...numbered("north-", 1, 14),
    ]);
  });

  it.each<{ kind: NetworkScene["kind"]; label: string; networkFocus: Nullable<string> }>([
    { kind: "focus", label: "a group on the map", networkFocus: "north" },
    { kind: "overview", label: "a group missing from the map", networkFocus: "missing" },
    { kind: "overview", label: "no group", networkFocus: null },
  ])("shows the network $kind for $label", ({ kind, networkFocus }) => {
    const presentation = presentationFor({
      graph: FOCUS_GRAPH,
      networkFocus,
      params: NETWORK_PARAMS,
    });

    expect(presentation?.network?.scene.kind).toBe(kind);
  });

  it("focuses a group whose id arrives in upper case", () => {
    const cluster: CharacterGraphClusterView = {
      groupType: "family",
      id: GROUP.shouting,
      kind: "group",
      name: "Kaer Morhen",
      size: 2,
    };
    const graph = makeRelationshipGraph({
      clusters: [cluster],
      nodes: [CHARACTER.geralt, CHARACTER.ciri].map((id) =>
        makeRelationshipGraphNode({ clusterId: GROUP.shouting, id }),
      ),
    });
    const presentation = presentationFor({
      graph,
      networkFocus: "f1f1f1f1-0000-4000-8000-00000000000a",
      params: NETWORK_PARAMS,
    });

    expect(presentation?.network?.scene.kind).toBe("focus");
  });

  it("keeps a network without named groups in one ungrouped bucket instead of fragments", () => {
    const presentation = presentationFor({ graph: PERSON_GRAPH, params: NETWORK_PARAMS });

    expect(presentation?.network?.index.buckets.map((bucket) => bucket.id)).toEqual([
      "cluster:group:none",
    ]);
  });

  it.each<{
    graph: CharacterGraphView;
    label: string;
    notices: GraphPresentationNotice[];
  }>([
    {
      graph: {
        ...OVERVIEW_GRAPH,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      },
      label: "a truncated network",
      notices: ["networkTruncated"],
    },
    {
      graph: {
        ...OVERVIEW_GRAPH,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: true, truncated: false },
      },
      label: "a network with locked relationships",
      notices: ["locked"],
    },
    { graph: PERSON_GRAPH, label: "a network without named groups", notices: [] },
    { graph: OVERVIEW_GRAPH, label: "a complete grouped network", notices: [] },
  ])("shows the network notices for $label", ({ graph, notices }) => {
    expect(presentationFor({ graph, params: NETWORK_PARAMS })?.notices).toEqual(notices);
  });

  it.each<{
    filters: Partial<GraphWorkspaceParams>;
    graph: CharacterGraphView;
    label: string;
    networkFocus: Nullable<string>;
    notices: GraphPresentationNotice[];
  }>([
    {
      filters: {},
      graph: GROUP_ISLANDS_GRAPH,
      label: "groups without links between them",
      networkFocus: null,
      notices: ["networkNoGroupLinks"],
    },
    {
      filters: { categories: ["family"] },
      graph: GROUP_ISLANDS_GRAPH,
      label: "filtered groups without links between them",
      networkFocus: null,
      notices: ["networkNoGroupLinksFiltered"],
    },
    {
      filters: {},
      graph: SHARED_NEIGHBOUR_GRAPH,
      label: "a focused group whose members share only an outside partner",
      networkFocus: "north",
      notices: ["networkNoInternalLinks"],
    },
    {
      filters: { networkRoles: ["major"] },
      graph: SHARED_NEIGHBOUR_GRAPH,
      label: "a role-filtered focused group without links inside",
      networkFocus: "north",
      notices: ["networkNoInternalLinksFiltered"],
    },
    {
      filters: {},
      graph: GROUP_ISLANDS_GRAPH,
      label: "the overview that stands in for a missing focused group",
      networkFocus: "missing",
      notices: [],
    },
  ])("explains the missing lines of $label", ({ filters, graph, networkFocus, notices }) => {
    const presentation = presentationFor({
      graph,
      networkFocus,
      params: { ...NETWORK_PARAMS, ...filters },
    });

    expect(presentation?.notices).toEqual(notices);
  });

  it.each<{
    empty: GraphPresentationEmpty;
    filters: Pick<GraphWorkspaceParams, "categories" | "types">;
    view: GraphWorkspaceView;
  }>([
    { empty: "filteredEmpty", filters: { categories: ["social"], types: [] }, view: "person" },
    { empty: "noRelations", filters: { categories: [], types: [] }, view: "person" },
  ])("explains an empty $view map as $empty", ({ empty, filters, view }) => {
    const params = { ...PERSON_PARAMS, ...filters, view };

    expect(presentationFor({ graph: LONE_GRAPH, params })?.empty).toBe(empty);
  });

  it.each<{
    filters: Pick<GraphWorkspaceParams, "categories" | "types">;
    label: string;
    notices: GraphPresentationNotice[];
  }>([
    {
      filters: { categories: [], types: [] },
      label: "without filters",
      notices: ["networkUnlinked"],
    },
    {
      filters: { categories: [], types: ["friend_of"] },
      label: "with active filters",
      notices: ["networkUnlinkedFiltered"],
    },
  ])("keeps the characters of an unlinked network on the map $label", ({ filters, notices }) => {
    const presentation = presentationFor({
      graph: LONE_GRAPH,
      params: { ...NETWORK_PARAMS, ...filters },
    });

    expect({ empty: presentation?.empty, notices: presentation?.notices }).toEqual({
      empty: null,
      notices,
    });
  });

  it("keeps the ungrouped characters on the map when only the group filter hides the real groups", () => {
    const presentation = presentationFor({
      graph: FILTERABLE_GRAPH,
      networkGroups: "some",
      params: { ...NETWORK_PARAMS, networkGroups: ["none"] },
    });

    expect({
      characters: presentation?.network?.index.totals.characters,
      empty: presentation?.empty,
      groups: presentation?.network?.index.totals.groups,
    }).toEqual({ characters: 1, empty: null, groups: 0 });
  });

  it("stacks no notice above the empty state of a network without real groups", () => {
    const presentation = presentationFor({
      graph: LONE_GRAPH,
      networkGroups: "none",
      params: NETWORK_PARAMS,
    });

    expect({ empty: presentation?.empty, notices: presentation?.notices }).toEqual({
      empty: "networkNoGroups",
      notices: [],
    });
  });

  it.each<{
    graph: CharacterGraphView;
    label: string;
    networkFocus: Nullable<string>;
  }>([
    { graph: LONE_GRAPH, label: "an unlinked network", networkFocus: null },
    { graph: GROUP_ISLANDS_GRAPH, label: "groups without links between them", networkFocus: null },
    {
      graph: SHARED_NEIGHBOUR_GRAPH,
      label: "a focused group without links inside",
      networkFocus: "north",
    },
  ])(
    "explains only the partial data of a truncated response for $label",
    ({ graph, networkFocus }) => {
      const presentation = presentationFor({
        graph: {
          ...graph,
          hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
        },
        networkFocus,
        params: NETWORK_PARAMS,
      });

      expect(presentation?.notices).toEqual(["networkTruncated"]);
    },
  );

  it.each<{
    empty: GraphPresentationEmpty;
    filters: Pick<GraphWorkspaceParams, "categories" | "types">;
    label: string;
  }>([
    { empty: "networkEmpty", filters: { categories: [], types: [] }, label: "without filters" },
    {
      empty: "filteredEmpty",
      filters: { categories: ["social"], types: [] },
      label: "filtered by category",
    },
    {
      empty: "filteredEmpty",
      filters: { categories: [], types: ["friend_of"] },
      label: "filtered by type",
    },
  ])("explains a network without characters $label as $empty", ({ empty, filters }) => {
    const graph = makeRelationshipGraph({ edges: [], nodes: [] });
    const presentation = presentationFor({ graph, params: { ...NETWORK_PARAMS, ...filters } });

    expect({
      empty: presentation?.empty,
      isUnlinked: presentation?.notices.includes("networkUnlinked"),
    }).toEqual({ empty, isUnlinked: false });
  });

  it("indexes only the characters and pairs left by the group and role filters", () => {
    const presentation = presentationFor({
      graph: FILTERABLE_GRAPH,
      params: { ...NETWORK_PARAMS, networkGroups: ["north", "south"], networkRoles: ["major"] },
    });
    const index = presentation?.network?.index;

    expect({
      links: index?.bucketLinks.map(({ id, pairCount }) => ({ id, pairCount })),
      totals: index?.totals,
    }).toEqual({
      links: [{ id: "aggregate:cluster:group:north:cluster:group:south", pairCount: 1 }],
      totals: { characters: 2, groups: 2, pairs: 1, relations: 1 },
    });
  });

  it.each<{ filters: Partial<GraphNetworkFilters>; label: string }>([
    { filters: { networkGroups: ["west"] }, label: "a group filter" },
    { filters: { networkRoles: ["mentioned"] }, label: "a role filter" },
  ])("explains a network emptied by $label alone as filtered", ({ filters }) => {
    const presentation = presentationFor({
      graph: FILTERABLE_GRAPH,
      networkGroups: "some",
      params: { ...NETWORK_PARAMS, ...filters },
    });

    expect(presentation?.empty).toBe("filteredEmpty");
  });

  it("keeps the truncation notice of a partial network after the group filter", () => {
    const presentation = presentationFor({
      graph: {
        ...FILTERABLE_GRAPH,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      },
      params: { ...NETWORK_PARAMS, networkGroups: ["north", "south"] },
    });

    expect(presentation?.notices).toEqual(["networkTruncated"]);
  });

  it.each<{ empty: Nullable<GraphPresentationEmpty>; networkGroups: NetworkGroupsAvailability }>([
    { empty: "networkNoGroups", networkGroups: "none" },
    { empty: null, networkGroups: "unknown" },
    { empty: null, networkGroups: "some" },
  ])("explains a network whose groups are $networkGroups as $empty", ({ empty, networkGroups }) => {
    const presentation = presentationFor({
      graph: PERSON_GRAPH,
      networkGroups,
      params: NETWORK_PARAMS,
    });

    expect(presentation?.empty).toBe(empty);
  });

  it("explains nothing when the map has relationships", () => {
    const presentation = presentationFor({ graph: PERSON_GRAPH, params: PERSON_PARAMS });

    expect(presentation?.empty).toBeNull();
  });

  it.each<{
    hiddenContent: CharacterGraphHiddenContentView;
    label: string;
    notices: GraphPresentationNotice[];
  }>([
    {
      hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      label: "a truncated graph",
      notices: ["truncated"],
    },
    {
      hiddenContent: { hasHiddenEdges: false, hasLockedEdges: true, truncated: false },
      label: "locked relationships",
      notices: ["locked"],
    },
    {
      hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
      label: "a complete graph",
      notices: [],
    },
  ])("shows the notices for $label", ({ hiddenContent, notices }) => {
    const graph = { ...PERSON_GRAPH, hiddenContent };

    expect(presentationFor({ graph, params: PERSON_PARAMS })?.notices).toEqual(notices);
  });

  it.each<GraphWorkspaceView>(["person", "network"])(
    "carries no family tree in the %s view",
    (view) => {
      const params = { ...PERSON_PARAMS, view };

      expect(presentationFor({ graph: PERSON_GRAPH, params })?.tree).toBeNull();
    },
  );
});

describe("buildGraphWorkspacePresentation for the family tree", () => {
  it("counts characters, character pairs and individual relationships separately", () => {
    const presentation = treePresentationFor(
      makeTree({
        edges: [KIN_EDGE.parent, KIN_EDGE.guardian, KIN_EDGE.spouse],
        lineage: [KIN_LINK.parent],
      }),
    );

    expect(presentation?.counters).toEqual({ edges: 3, kind: "tree", nodes: 3, pairs: 2 });
  });

  it("carries the family tree scene rooted at the focus character", () => {
    const presentation = treePresentationFor(
      makeTree({ edges: [KIN_EDGE.parent], lineage: [KIN_LINK.parent] }),
    );

    expect(presentation?.tree?.scene.rootId).toBe(KIN.root);
  });

  it("explains a tree with only its root as treeRootOnly", () => {
    const presentation = treePresentationFor(makeTree({ edges: [], lineage: [] }));

    expect(presentation?.empty).toBe("treeRootOnly");
  });

  it("tells hidden relatives apart from missing ones when the options hide every link", () => {
    const presentation = treePresentationFor(makeTree({ edges: [KIN_EDGE.spouse], lineage: [] }), {
      ...TREE_SCENE.defaultOptions,
      marriages: false,
    });

    expect(presentation?.empty).toBe("treeFiltered");
    expect(presentation?.counters).toEqual({ edges: 0, kind: "tree", nodes: 1, pairs: 0 });
  });

  it.each<{ label: string; notices: GraphPresentationNotice[]; tree: FamilyTreeGraphView }>([
    {
      label: "a truncated tree",
      notices: ["treeTruncated"],
      tree: makeTree({
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      }),
    },
    {
      label: "a spouse without any lineage",
      notices: ["noAncestry"],
      tree: makeTree({ edges: [KIN_EDGE.spouse], lineage: [] }),
    },
    {
      label: "fewer ancestors than requested",
      notices: ["treeFewerAncestors"],
      tree: makeTree({ ancestors: 3 }),
    },
    {
      label: "a lineage link that spans two generations",
      notices: [],
      tree: makeTree({
        edges: [KIN_EDGE.parent, KIN_EDGE.child, KIN_EDGE.parentOfChild],
        lineage: [KIN_LINK.parent, KIN_LINK.child, KIN_LINK.parentOfChild],
      }),
    },
    {
      label: "a tree that reaches as far as requested",
      notices: [],
      tree: makeTree(),
    },
  ])("shows the tree notices for $label", ({ notices, tree }) => {
    expect(treePresentationFor(tree)?.notices).toEqual(notices);
  });
});

describe("buildGraphWorkspacePresentation for the whole genealogy", () => {
  it("counts only the shown characters and their generations", () => {
    expect(genealogyPresentationFor(makeGenealogy())?.counters).toEqual({
      generations: 3,
      kind: "genealogy",
      nodes: 4,
    });
  });

  it("counts the characters and generations still on the map after a collapse", () => {
    const presentation = genealogyPresentationFor(makeGenealogy(), {
      collapsedIds: new Set([LINE.child]),
    });

    expect(presentation?.counters).toEqual({ generations: 2, kind: "genealogy", nodes: 3 });
  });

  it("carries the genealogy scene with no root and no branch tree", () => {
    const presentation = genealogyPresentationFor(makeGenealogy());

    expect({
      genealogyNodes: presentation?.genealogy?.scene.nodes.length,
      rootId: presentation?.rootId,
      tree: presentation?.tree,
    }).toEqual({ genealogyNodes: 4, rootId: null, tree: null });
  });

  it("explains a genealogy without relationships as genealogyEmpty", () => {
    const presentation = genealogyPresentationFor(makeGenealogy({ edges: [], lineage: [] }));

    expect(presentation?.empty).toBe("genealogyEmpty");
  });

  it.each<{
    expansion: GenealogyExpansion;
    genealogy: BookFamilyTreeView;
    label: string;
    notices: GraphPresentationNotice[];
  }>([
    {
      expansion: EMPTY_GENEALOGY_EXPANSION,
      genealogy: makeGenealogy({
        edges: [LINE_EDGE.child, LINE_EDGE.grandchild, LINE_EDGE.outsider],
        lineage: [LINE_LINK.child, LINE_LINK.grandchild, LINE_LINK.outsider],
      }),
      label: "two unrelated families",
      notices: ["genealogyComponents"],
    },
    {
      expansion: EMPTY_GENEALOGY_EXPANSION,
      genealogy: makeGenealogy({
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      }),
      label: "a truncated genealogy",
      notices: ["genealogyTruncated"],
    },
    {
      expansion: { collapsedIds: new Set([LINE.child]) },
      genealogy: makeGenealogy(),
      label: "a collapsed branch, whose state the toolbar and the node show",
      notices: [],
    },
    {
      expansion: EMPTY_GENEALOGY_EXPANSION,
      genealogy: makeGenealogy(),
      label: "one complete family",
      notices: [],
    },
  ])("shows the genealogy notices for $label", ({ expansion, genealogy, notices }) => {
    expect(genealogyPresentationFor(genealogy, expansion)?.notices).toEqual(notices);
  });
});

describe("buildGraphWorkspacePresentation for a crowded person view", () => {
  const leafIds = numbered("leaf-", 1, 13);
  const childIds = numbered("child-", 1, 11);
  const crowdedGraph = makeRelationshipGraph({
    edges: [
      ...[CHARACTER.ciri, ...leafIds].map((id) => [CHARACTER.geralt, id] as const),
      ...childIds.map((id) => [CHARACTER.ciri, id] as const),
    ].map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: [CHARACTER.geralt, CHARACTER.ciri, ...leafIds, ...childIds].map((id) =>
      makeRelationshipGraphNode({ id }),
    ),
  });

  it("shows every character the graph returned", () => {
    const presentation = presentationFor({ graph: crowdedGraph, params: PERSON_PARAMS });

    expect(presentation?.characters.size).toBe(26);
  });

  it("counts every character the graph returned", () => {
    const presentation = presentationFor({ graph: crowdedGraph, params: PERSON_PARAMS });

    expect(presentation?.counters).toMatchObject({ kind: "person", nodes: 26 });
  });

  it("offers no hidden rings to show more of", () => {
    const presentation = presentationFor({ graph: crowdedGraph, params: PERSON_PARAMS });

    expect(presentation).not.toHaveProperty("moreHops");
  });

  it("still notices a truncated graph", () => {
    const presentation = presentationFor({
      graph: {
        ...crowdedGraph,
        hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: true },
      },
      params: PERSON_PARAMS,
    });

    expect(presentation?.notices).toContain("truncated");
  });

  it("does not call a map of 26 characters dense", () => {
    const presentation = presentationFor({ graph: crowdedGraph, params: PERSON_PARAMS });

    expect(presentation?.person).toEqual({ isDense: false });
  });

  it.each([
    { characters: 60, isDense: false, leafCount: 59 },
    { characters: 61, isDense: true, leafCount: 60 },
  ])("calls a map of $characters visible characters dense: $isDense", ({ isDense, leafCount }) => {
    const leaves = numbered("leaf-", 1, leafCount);
    const graph = makeRelationshipGraph({
      edges: leaves.map((id) =>
        makeRelationshipGraphEdge({
          id: `edge:${CHARACTER.geralt}:${id}`,
          source: CHARACTER.geralt,
          target: id,
        }),
      ),
      nodes: [CHARACTER.geralt, ...leaves].map((id) => makeRelationshipGraphNode({ id })),
    });

    const presentation = presentationFor({ graph, params: PERSON_PARAMS });

    expect(presentation?.person).toEqual({ isDense });
  });
});

describe("buildGraphWorkspacePresentation person density outside the person view", () => {
  it("leaves the person density empty in the network view", () => {
    const presentation = presentationFor({ graph: OVERVIEW_GRAPH, params: NETWORK_PARAMS });

    expect(presentation?.person).toBeNull();
  });

  it("leaves the person density empty in the family tree", () => {
    const presentation = treePresentationFor(
      makeTree({ edges: [KIN_EDGE.parent], lineage: [KIN_LINK.parent] }),
    );

    expect(presentation?.person).toBeNull();
  });
});

describe("buildGraphWorkspacePresentation for the person view filtered by role", () => {
  const familyGraph = makeRelationshipGraph({
    edges: [
      makeRelationshipGraphEdge({
        id: "edge-parent",
        source: CHARACTER.strangerFirst,
        target: CHARACTER.geralt,
        type: "biological_parent_of",
      }),
      makeRelationshipGraphEdge({
        id: "edge-first-child",
        source: CHARACTER.geralt,
        target: CHARACTER.ciri,
        type: "biological_parent_of",
      }),
      makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-spouse",
        source: CHARACTER.geralt,
        target: CHARACTER.strangerSecond,
        type: "spouse_of",
      }),
      makeRelationshipGraphEdge({
        id: "edge-second-child",
        source: CHARACTER.yennefer,
        target: CHARACTER.geralt,
        type: "biological_child_of",
      }),
    ],
    nodes: Object.values(CHARACTER).map((id) => makeRelationshipGraphNode({ id })),
  });

  const childrenParams: GraphWorkspaceParams = { ...PERSON_PARAMS, types: ["biological_child_of"] };

  it("counts only the children of the root", () => {
    const presentation = presentationFor({ graph: familyGraph, params: childrenParams });

    expect(presentation?.counters).toEqual({
      edges: 2,
      kind: "person",
      neighbors: 2,
      nodes: 3,
      pairs: 2,
    });
  });

  it("draws and lists only the relationships to the children of the root", () => {
    const presentation = presentationFor({ graph: familyGraph, params: childrenParams });

    expect({
      connections: presentation?.connections.map((connection) => connection.edgeIds),
      edges: new Set(presentation?.edges.map((edge) => edge.id)),
    }).toEqual({
      connections: [["edge-first-child"], ["edge-second-child"]],
      edges: new Set(["edge-first-child", "edge-second-child"]),
    });
  });

  it("explains a root left alone by the type as filtered, not as without relations", () => {
    const params: GraphWorkspaceParams = { ...PERSON_PARAMS, types: ["enemy_of"] };

    expect(presentationFor({ graph: familyGraph, params })?.empty).toBe("filteredEmpty");
  });
});

describe("buildGraphWorkspacePresentation for a person view with collapsed branches", () => {
  const ciriChildIds = numbered("ciri-child-", 1, 12);
  const yenneferChildIds = numbered("yennefer-child-", 1, 12);
  const branchGraph = makeRelationshipGraph({
    edges: [
      [CHARACTER.geralt, CHARACTER.ciri] as const,
      [CHARACTER.geralt, CHARACTER.yennefer] as const,
      ...ciriChildIds.map((id) => [CHARACTER.ciri, id] as const),
      ...yenneferChildIds.map((id) => [CHARACTER.yennefer, id] as const),
    ].map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: [
      CHARACTER.geralt,
      CHARACTER.ciri,
      CHARACTER.yennefer,
      ...ciriChildIds,
      ...yenneferChildIds,
    ].map((id) => makeRelationshipGraphNode({ id })),
  });

  function collapsed(...nodeIds: string[]): PersonExpansion {
    return nodeIds.reduce(
      (expansion, nodeId) => withPersonBranch({ expansion, nodeId, state: "collapsed" }),
      EMPTY_PERSON_EXPANSION,
    );
  }

  function branchPresentation(person: PersonExpansion) {
    return presentationFor({ graph: branchGraph, params: PERSON_PARAMS, person });
  }

  function openPositionsWithout(hiddenIds: readonly string[]) {
    const open = [...(branchPresentation(EMPTY_PERSON_EXPANSION)?.positions ?? [])];
    return new Map(open.filter(([id]) => !hiddenIds.includes(id)));
  }

  it("keeps every character left on the map where it stood before the branch collapsed", () => {
    expect(branchPresentation(collapsed(CHARACTER.ciri))?.positions).toEqual(
      openPositionsWithout(ciriChildIds),
    );
  });

  it("puts a re-expanded branch back where it stood while another branch stays collapsed", () => {
    const reopened = withPersonBranch({
      expansion: collapsed(CHARACTER.ciri, CHARACTER.yennefer),
      nodeId: CHARACTER.ciri,
      state: "expanded",
    });

    expect(branchPresentation(reopened)?.positions).toEqual(openPositionsWithout(yenneferChildIds));
  });

  it("counts only the characters and relationships left on the map once a branch collapses", () => {
    expect(branchPresentation(collapsed(CHARACTER.ciri))?.counters).toEqual({
      edges: 14,
      kind: "person",
      neighbors: 2,
      nodes: 15,
      pairs: 14,
    });
  });

  it("offers expanding a collapsed branch with the characters it would add", () => {
    expect(
      branchPresentation(collapsed(CHARACTER.ciri))?.characters.get(CHARACTER.ciri),
    ).toMatchObject({ branchSize: 12, canCollapse: false, canExpand: true });
  });
});

function genealogyPresentationFor(
  genealogy: BookFamilyTreeView,
  expansion: GenealogyExpansion = EMPTY_GENEALOGY_EXPANSION,
) {
  return buildGraphWorkspacePresentation({
    data: { genealogy, kind: "genealogy" },
    genealogy: expansion,
    networkFocus: null,
    networkGroups: "unknown",
    params: { ...DEFAULT_PARAMS, treeScope: "full", view: "tree" },
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
}

function makeGenealogy(overrides: Partial<BookFamilyTreeView> = {}): BookFamilyTreeView {
  return {
    diagnostics: [],
    edges: [LINE_EDGE.child, LINE_EDGE.guardian, LINE_EDGE.grandchild, LINE_EDGE.spouse],
    graphVersion: "genealogy-v1",
    hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
    houses: [],
    lineage: [LINE_LINK.child, LINE_LINK.grandchild],
    nodes: [...Object.values(LINE), ...Object.values(OUTSIDER)].map((id) =>
      makeRelationshipGraphNode({ id }),
    ),
    scope: "book",
    updatedAt: null,
    ...overrides,
  };
}

function makeGroupedGraph({
  links,
  memberIds,
}: {
  links: readonly (readonly [string, string])[];
  memberIds: readonly string[];
}): CharacterGraphView {
  const groupOf = (id: string) => id.slice(0, id.lastIndexOf("-"));
  return makeRelationshipGraph({
    clusters: [...new Set(memberIds.map(groupOf))].map((id): CharacterGraphClusterView => ({
      groupType: "family",
      id,
      kind: "group",
      name: id,
      size: 1,
    })),
    edges: links.map(([source, target]) =>
      makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
    ),
    nodes: memberIds.map((id) => makeRelationshipGraphNode({ clusterId: groupOf(id), id })),
  });
}

function makeTree(overrides: Partial<FamilyTreeGraphView> = {}): FamilyTreeGraphView {
  return {
    ancestors: 1,
    descendants: 1,
    diagnostics: [],
    edges: [KIN_EDGE.parent, KIN_EDGE.child],
    focusCharacterId: KIN.root,
    graphVersion: "tree-v1",
    hiddenContent: { hasHiddenEdges: false, hasLockedEdges: false, truncated: false },
    lineage: [KIN_LINK.parent, KIN_LINK.child],
    nodes: Object.values(KIN).map((id) => makeRelationshipGraphNode({ id })),
    projection: "family_tree",
    updatedAt: null,
    ...overrides,
  };
}

function numbered(prefix: string, first: number, last: number): string[] {
  return Array.from(
    { length: last - first + 1 },
    (_, offset) => `${prefix}${String(first + offset).padStart(2, "0")}`,
  );
}

function presentationFor({
  graph,
  networkFocus = null,
  networkGroups = "unknown",
  params,
  person = EMPTY_PERSON_EXPANSION,
}: {
  graph: CharacterGraphView;
  networkFocus?: Nullable<string>;
  networkGroups?: NetworkGroupsAvailability;
  params: GraphWorkspaceParams;
  person?: PersonExpansion;
}) {
  return buildGraphWorkspacePresentation({
    data: { graph, kind: "graph" },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    networkFocus,
    networkGroups,
    params,
    person,
    treeOptions: TREE_SCENE.defaultOptions,
  });
}

function treePresentationFor(
  tree: FamilyTreeGraphView,
  treeOptions: TreeOptions = TREE_SCENE.defaultOptions,
) {
  return buildGraphWorkspacePresentation({
    data: { kind: "tree", tree },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    networkFocus: null,
    networkGroups: "unknown",
    params: { ...DEFAULT_PARAMS, characterId: tree.focusCharacterId, view: "tree" },
    person: EMPTY_PERSON_EXPANSION,
    treeOptions,
  });
}
