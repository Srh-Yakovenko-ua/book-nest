import type { CharacterGraphClusterView, Nullable } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { NetworkBucket } from "../../model/workspace/graph-network-index";
import type { GraphNetworkPanelEntry } from "../../model/workspace/graph-network-panel-memory";
import type { GraphNetworkPanels } from "./graph-network-panel";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex, toNetworkBucketId } from "../../model/workspace/graph-network-index";
import { GraphNetworkPanel } from "./graph-network-panel";
import { toGraphNetworkPanelTarget } from "./graph-network-panel-target";

const copy = {
  controls: messages.relationships.workspace.networkControls,
  group: messages.relationships.workspace.networkGroup,
  networkPanel: messages.relationships.workspace.networkPanel,
  panel: messages.relationships.workspace.panel,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const GROUP_IDS = {
  north: "0d0d0d0d-0000-4000-8000-000000000001",
  south: "0d0d0d0d-0000-4000-8000-000000000002",
} as const;

const GROUP_NAMES = { north: "North", south: "South" } as const;

const BUCKET_IDS = {
  north: toNetworkBucketId(GROUP_IDS.north),
  south: toNetworkBucketId(GROUP_IDS.south),
} as const;

const CLUSTERS: CharacterGraphClusterView[] = [
  { groupType: "family", id: GROUP_IDS.north, kind: "group", name: GROUP_NAMES.north, size: 2 },
  { groupType: "family", id: GROUP_IDS.south, kind: "group", name: GROUP_NAMES.south, size: 1 },
];

const CHARACTERS = {
  arya: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.north,
    id: "0e0e0e0e-0000-4000-8000-000000000001",
    name: "Arya",
  }),
  cersei: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.south,
    id: "0e0e0e0e-0000-4000-8000-000000000003",
    name: "Cersei",
  }),
  jon: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.north,
    id: "0e0e0e0e-0000-4000-8000-000000000002",
    name: "Jon",
  }),
};

const INDEX = buildNetworkIndex({
  graph: makeRelationshipGraph({
    clusterBy: "group",
    clusters: CLUSTERS,
    edges: [
      makeRelationshipGraphEdge({
        id: "rel-arya-jon",
        source: CHARACTERS.arya.id,
        target: CHARACTERS.jon.id,
      }),
      makeRelationshipGraphEdge({
        id: "rel-arya-cersei-guardian",
        source: CHARACTERS.arya.id,
        target: CHARACTERS.cersei.id,
      }),
      makeRelationshipGraphEdge({
        category: "conflict",
        directionality: "symmetric",
        id: "rel-arya-cersei-enemy",
        source: CHARACTERS.arya.id,
        target: CHARACTERS.cersei.id,
        type: "enemy_of",
      }),
    ],
    nodes: Object.values(CHARACTERS),
  }),
});

const LINK_BY_ID = new Map(INDEX.bucketLinks.map((link) => [link.id, link]));

const LINK = onlyOf(INDEX.bucketLinks);

const NORTH_ENTRY = { id: BUCKET_IDS.north, kind: "group", tab: "members" } as const;

const TARGETS = {
  focusedNorth: targetOf({ entry: NORTH_ENTRY, focusBucketId: BUCKET_IDS.north }),
  north: targetOf({ entry: NORTH_ENTRY, focusBucketId: null }),
} as const;

const CROWDED_NORTH = buildNetworkIndex({
  graph: makeRelationshipGraph({
    clusterBy: "group",
    clusters: [
      { groupType: "family", id: GROUP_IDS.north, kind: "group", name: GROUP_NAMES.north, size: 6 },
    ],
    edges: [],
    nodes: Array.from({ length: 6 }, (_, index) =>
      makeRelationshipGraphNode({
        clusterId: GROUP_IDS.north,
        id: `0f0f0f0f-0000-4000-8000-00000000000${index + 1}`,
        name: `Stark ${index + 1}`,
      }),
    ),
  }),
});

const NORTH_SEARCH = translate("networkGroup.members.search", { kind: "group" });

function crowdedNorthPanel({
  focusBucketId,
  isFocusRestored = false,
}: {
  focusBucketId: Nullable<string>;
  isFocusRestored?: boolean;
}) {
  const target = toGraphNetworkPanelTarget({
    focusBucketId,
    index: CROWDED_NORTH,
    labelOf,
    linkById: new Map(CROWDED_NORTH.bucketLinks.map((link) => [link.id, link])),
    selection: NORTH_ENTRY,
  });
  if (target === null) throw new Error("the crowded fixture network lacks the north group");
  return panelOf({
    focusBucketId,
    index: CROWDED_NORTH,
    panels: makePanels({ isFocusRestored }),
    view: { kind: "details", target },
  });
}

function labelOf(bucket: NetworkBucket): string {
  return bucket.label.kind === "group" && bucket.label.name !== null
    ? bucket.label.name
    : bucket.key;
}

function makePanels(overrides: Partial<GraphNetworkPanels> = {}): GraphNetworkPanels {
  return {
    active: null,
    isFocusRestored: false,
    onClose: vi.fn(),
    onOpen: vi.fn(),
    onRestoreFocus: vi.fn(),
    ...overrides,
  };
}

function onlyOf<Item>(items: readonly Item[]): Item {
  const [item] = items;
  if (item === undefined) throw new Error("the fixture network lacks an expected item");
  return item;
}

function panelOf(overrides: Partial<ComponentProps<typeof GraphNetworkPanel>> = {}) {
  const focusBucketId = overrides.focusBucketId ?? null;
  return (
    <GraphNetworkPanel
      bookId="b0b0b0b0-0000-4000-8000-000000000000"
      focusBucketId={focusBucketId}
      hasSelection={false}
      index={INDEX}
      isCharacterOnMap={() => true}
      isPartial={false}
      labelOf={labelOf}
      onClose={vi.fn()}
      onExplore={vi.fn()}
      onExploreAround={vi.fn()}
      onFindPath={vi.fn()}
      onGroupTab={vi.fn()}
      onOpenAggregate={vi.fn()}
      onOpenConnection={vi.fn()}
      onOpenEntry={vi.fn()}
      onOpenGroupMap={vi.fn()}
      onOpenGroupMembers={vi.fn()}
      onOpenTree={vi.fn()}
      onPickCharacter={vi.fn()}
      onRestoreFocus={vi.fn()}
      panels={makePanels()}
      reader={{ currentPage: 120, finishedAt: null, readingStatus: "reading" }}
      relationshipActions={{}}
      resolveEntry={(entry) => resolveTarget({ entry, focusBucketId })}
      view={null}
      widthClass="wide"
      {...overrides}
    />
  );
}

function relatedGroupRow(name: string, pairCount: number): HTMLElement {
  const pairs = translate("networkGroup.pairs", { count: pairCount });
  return screen.getByRole("button", {
    name: (accessibleName) => accessibleName.startsWith(name) && accessibleName.endsWith(pairs),
  });
}

function renderPanel(overrides: Partial<ComponentProps<typeof GraphNetworkPanel>> = {}) {
  return renderWithProviders(panelOf(overrides));
}

function resolveTarget({
  entry,
  focusBucketId,
}: {
  entry: GraphNetworkPanelEntry;
  focusBucketId: Nullable<string>;
}): Nullable<GraphNetworkPanelTarget> {
  return toGraphNetworkPanelTarget({
    focusBucketId,
    index: INDEX,
    labelOf,
    linkById: LINK_BY_ID,
    selection: entry,
  });
}

function StatefulPanel({
  initial,
  isHelp,
  onOpenEntry,
}: {
  initial: GraphNetworkPanelEntry;
  isHelp: boolean;
  onOpenEntry: (entry: GraphNetworkPanelEntry) => void;
}) {
  const [entry, setEntry] = useState(initial);
  const target = targetOf({ entry, focusBucketId: null });
  return panelOf({
    onOpenAggregate: (id) => setEntry({ id, kind: "aggregate" }),
    onOpenConnection: (id) => setEntry({ id, kind: "connection" }),
    onOpenEntry,
    view: isHelp ? { kind: "help", suspended: target } : { kind: "details", target },
  });
}

function targetOf(input: {
  entry: GraphNetworkPanelEntry;
  focusBucketId: Nullable<string>;
}): GraphNetworkPanelTarget {
  const target = resolveTarget(input);
  if (target === null) throw new Error(`the fixture network has no ${input.entry.kind}`);
  return target;
}

describe("GraphNetworkPanel side panels", () => {
  it("titles the help panel after how the map works", () => {
    renderPanel({ view: { kind: "help", suspended: null } });

    const panel = screen.getByRole("complementary", { name: copy.controls.help.title });
    expect(
      within(panel).getByRole("heading", { level: 2, name: copy.controls.help.title }),
    ).toBeInTheDocument();
  });

  it("closes only the help panel from its close button and keeps the details", async () => {
    const onClose = vi.fn();
    const panels = makePanels({ active: "help" });
    renderPanel({ onClose, panels, view: { kind: "help", suspended: TARGETS.north } });

    await userEvent.click(screen.getByRole("button", { name: copy.controls.help.close }));

    expect(panels.onClose).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("names the close button of the help panel after the help, not the details", () => {
    renderPanel({
      panels: makePanels({ active: "help" }),
      view: { kind: "help", suspended: TARGETS.north },
    });

    expect(screen.getByRole("button", { name: copy.controls.help.close })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.panel.close })).not.toBeInTheDocument();
  });

  it("shows the help in place of the group details it suspends", () => {
    renderPanel({ view: { kind: "help", suspended: TARGETS.north } });

    const panel = screen.getByRole("complementary", { name: copy.controls.help.title });
    expect(
      within(panel).getByRole("heading", { level: 3, name: copy.controls.help.steps.groups.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.group.openMap })).not.toBeInTheDocument();
  });

  it("returns to the suspended group details once the help closes", () => {
    const { rerender } = renderPanel({ view: { kind: "help", suspended: TARGETS.north } });

    rerender(panelOf({ view: { kind: "details", target: TARGETS.north } }));

    const panel = screen.getByRole("complementary", { name: GROUP_NAMES.north });
    expect(within(panel).getByRole("button", { name: copy.group.openMap })).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: copy.controls.help.title }),
    ).not.toBeInTheDocument();
  });

  it("keeps the way back to the group across the help panel", async () => {
    const onOpenEntry = vi.fn();
    const { rerender } = renderWithProviders(
      <StatefulPanel initial={NORTH_ENTRY} isHelp={false} onOpenEntry={onOpenEntry} />,
    );
    await userEvent.click(relatedGroupRow(GROUP_NAMES.south, 1));
    rerender(<StatefulPanel initial={NORTH_ENTRY} isHelp onOpenEntry={onOpenEntry} />);

    rerender(<StatefulPanel initial={NORTH_ENTRY} isHelp={false} onOpenEntry={onOpenEntry} />);
    await userEvent.click(
      screen.getByRole("button", {
        name: translate("networkPanel.back.group", { kind: "group", name: GROUP_NAMES.north }),
      }),
    );

    expect(onOpenEntry).toHaveBeenCalledExactlyOnceWith(NORTH_ENTRY);
  });

  it("shows nothing while no panel is open", () => {
    renderPanel({ view: null });

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
});

describe("GraphNetworkPanel with a group selected", () => {
  it("heads the panel with the group name and its size", () => {
    renderPanel({ view: { kind: "details", target: TARGETS.north } });

    const panel = screen.getByRole("complementary", { name: GROUP_NAMES.north });
    expect(
      within(panel).getByRole("heading", { level: 2, name: GROUP_NAMES.north }),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText(translate("networkGroup.summary", { linkedGroups: 1, members: 2 })),
    ).toBeInTheDocument();
  });

  it("heads the panel of the group whose map is open with its name only", () => {
    renderPanel({
      focusBucketId: BUCKET_IDS.north,
      view: { kind: "details", target: TARGETS.focusedNorth },
    });

    const panel = screen.getByRole("complementary", { name: GROUP_NAMES.north });
    expect(
      within(panel).getByRole("heading", { level: 2, name: GROUP_NAMES.north }),
    ).toBeInTheDocument();
    expect(
      within(panel).queryByText(translate("networkGroup.summary", { linkedGroups: 1, members: 2 })),
    ).not.toBeInTheDocument();
  });

  it("closes the group details from the close button", async () => {
    const onClose = vi.fn();
    const panels = makePanels();
    renderPanel({ onClose, panels, view: { kind: "details", target: TARGETS.north } });

    await userEvent.click(screen.getByRole("button", { name: copy.panel.close }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(panels.onClose).not.toHaveBeenCalled();
  });

  it("shows the short overview without tabs for a group outside its map", () => {
    renderPanel({ view: { kind: "details", target: TARGETS.north } });

    expect(screen.getByRole("button", { name: copy.group.openMap })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("shows the characters and related groups tabs for the group whose map is open", () => {
    renderPanel({
      focusBucketId: BUCKET_IDS.north,
      view: { kind: "details", target: TARGETS.focusedNorth },
    });

    const tabs = screen.getByRole("tablist", { name: copy.group.tabs.label });
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual([
      translate("networkGroup.tabs.members", { count: 2 }),
      translate("networkGroup.tabs.links", { count: 1 }),
    ]);
    expect(screen.queryByRole("button", { name: copy.group.openMap })).not.toBeInTheDocument();
  });
});

describe("GraphNetworkPanel when a group map is entered again", () => {
  it("brings back the character search the restored map was left with", async () => {
    const { rerender } = renderWithProviders(
      crowdedNorthPanel({ focusBucketId: BUCKET_IDS.north }),
    );
    await userEvent.type(screen.getByRole("searchbox", { name: NORTH_SEARCH }), "stark 2");
    rerender(crowdedNorthPanel({ focusBucketId: null }));

    rerender(crowdedNorthPanel({ focusBucketId: BUCKET_IDS.north, isFocusRestored: true }));

    expect(screen.getByRole("searchbox", { name: NORTH_SEARCH })).toHaveValue("stark 2");
  });

  it("starts the character search over when the map is opened anew", async () => {
    const { rerender } = renderWithProviders(
      crowdedNorthPanel({ focusBucketId: BUCKET_IDS.north }),
    );
    await userEvent.type(screen.getByRole("searchbox", { name: NORTH_SEARCH }), "stark 2");
    rerender(crowdedNorthPanel({ focusBucketId: null }));

    rerender(crowdedNorthPanel({ focusBucketId: BUCKET_IDS.north }));

    expect(screen.getByRole("searchbox", { name: NORTH_SEARCH })).toHaveValue("");
  });
});

describe("GraphNetworkPanel back navigation", () => {
  it("returns from a pair to the aggregate it was opened from", async () => {
    const onOpenEntry = vi.fn();
    const names = translate("networkPanel.aggregate.pairs.names", {
      first: CHARACTERS.arya.displayName,
      second: CHARACTERS.cersei.displayName,
    });
    renderWithProviders(
      <StatefulPanel
        initial={{ id: LINK.id, kind: "aggregate" }}
        isHelp={false}
        onOpenEntry={onOpenEntry}
      />,
    );
    const pairs = screen.getByRole("region", { name: copy.networkPanel.aggregate.pairs.title });
    await userEvent.click(
      within(pairs).getByRole("button", { name: (name) => name.includes(`${names}:`) }),
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("networkPanel.back.aggregate", {
          source: GROUP_NAMES.north,
          target: GROUP_NAMES.south,
        }),
      }),
    );

    expect(onOpenEntry).toHaveBeenCalledExactlyOnceWith({ id: LINK.id, kind: "aggregate" });
  });
});
