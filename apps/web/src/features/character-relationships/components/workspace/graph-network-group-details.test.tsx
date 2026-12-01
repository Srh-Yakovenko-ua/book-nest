import type { CharacterGraphClusterView, Nullable } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";
import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";
import type { GraphNetworkGroupLinkItem } from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";
import type { GraphNetworkGroupTab } from "./graph-scene-context";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { GraphNetworkGroupDetails } from "./graph-network-group-details";
import { GraphNetworkPanel } from "./graph-network-panel";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const GROUP = "House Stark";

const STARKS = {
  arya: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000001", name: "Arya" }),
  jon: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000002", name: "Jon" }),
  sansa: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000003", name: "Sansa" }),
};

const MEMBERS: GraphNetworkGroupMember[] = [
  { isOnMap: true, node: STARKS.arya, pairCount: 3 },
  { isOnMap: false, node: STARKS.jon, pairCount: 1 },
  { isOnMap: true, node: STARKS.sansa, pairCount: 2 },
];

const LINK = {
  arryn: linkTo({ key: "arryn", label: "House Arryn", pairCount: 1 }),
  frey: linkTo({ key: "frey", label: "House Frey", pairCount: 1 }),
  greyjoy: linkTo({ key: "greyjoy", label: "House Greyjoy", pairCount: 2 }),
  lannister: linkTo({ key: "lannister", label: "House Lannister", pairCount: 5 }),
  tully: linkTo({ key: "tully", label: "House Tully", pairCount: 3 }),
  tyrell: linkTo({ key: "tyrell", label: "House Tyrell", pairCount: 3 }),
};

const LINKS: GraphNetworkGroupLinkItem[] = [
  LINK.lannister,
  LINK.tully,
  LINK.tyrell,
  LINK.greyjoy,
  LINK.arryn,
  LINK.frey,
];

const INTERNAL_PAIRS = 2;

const RELATED_PREFIX = copy.networkGroup.related.open.slice(
  0,
  copy.networkGroup.related.open.indexOf("{"),
);

const LINK_PREFIX = copy.networkGroup.links.open.slice(
  0,
  copy.networkGroup.links.open.indexOf("{"),
);

const INTERNAL_PREFIX = copy.networkGroup.links.internal.slice(
  0,
  copy.networkGroup.links.internal.indexOf("{"),
);

function GroupDetails(overrides: Partial<ComponentProps<typeof GraphNetworkGroupDetails>>) {
  const [tab, setTab] = useState<GraphNetworkGroupTab>("overview");

  return (
    <GraphNetworkGroupDetails
      canOpenMap
      groupLabel={GROUP}
      internalPairCount={INTERNAL_PAIRS}
      links={LINKS}
      members={MEMBERS}
      onOpenAggregate={vi.fn()}
      onOpenGroup={vi.fn()}
      onOpenMap={vi.fn()}
      onPickCharacter={vi.fn()}
      {...overrides}
      onTabChange={setTab}
      tab={tab}
    />
  );
}

function linkName(link: GraphNetworkGroupLinkItem): string {
  return translate("networkGroup.links.open", { count: link.pairCount, name: link.label });
}

function linkRows(): HTMLElement[] {
  return screen.queryAllByRole("button", { name: (name) => name.startsWith(LINK_PREFIX) });
}

function linkTo({
  key,
  label,
  pairCount,
}: {
  key: string;
  label: string;
  pairCount: number;
}): GraphNetworkGroupLinkItem {
  return {
    aggregateId: `aggregate:stark:${key}`,
    bucketId: `cluster:group:${key}`,
    categories: ["family"],
    label,
    pairCount,
  };
}

function relatedName(link: GraphNetworkGroupLinkItem): string {
  return translate("networkGroup.related.open", { count: link.pairCount, name: link.label });
}

function relatedRows(): HTMLElement[] {
  return screen.queryAllByRole("button", { name: (name) => name.startsWith(RELATED_PREFIX) });
}

function renderDetails(overrides: Partial<ComponentProps<typeof GraphNetworkGroupDetails>> = {}) {
  renderWithProviders(<GroupDetails {...overrides} />);
}

describe("GraphNetworkGroupDetails", () => {
  it("offers the overview, members and links tabs and opens on the overview", () => {
    renderDetails();

    const tabs = within(screen.getByRole("tablist", { name: copy.networkGroup.tabs.label }));
    expect(tabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      copy.networkGroup.tabs.overview,
      translate("networkGroup.tabs.members", { count: MEMBERS.length }),
      copy.networkGroup.tabs.links,
    ]);
    expect(tabs.getByRole("tab", { name: copy.networkGroup.tabs.overview })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("counts the members, the linked groups and the pairs inside the group", () => {
    renderDetails();

    const stats = screen.getByRole("region", { name: copy.networkGroup.stats.label });
    expect(
      within(stats)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual([
      translate("networkGroup.stats.members", { count: 3 }),
      translate("networkGroup.stats.linkedGroups", { count: 6 }),
      translate("networkGroup.stats.internalPairs", { count: INTERNAL_PAIRS }),
    ]);
    expect(
      within(stats)
        .getAllByRole("definition")
        .map((definition) => definition.textContent),
    ).toEqual(["3", "6", "2"]);
  });

  it("puts the open map button before the related groups", () => {
    renderDetails();

    const overview = screen.getByRole("tabpanel", { name: copy.networkGroup.tabs.overview });
    const [first, second] = within(overview).getAllByRole("button");
    expect(first).toHaveAccessibleName(copy.networkGroup.openMap);
    expect(second).toHaveAccessibleName(relatedName(LINK.lannister));
  });

  it("opens the group map when asked", async () => {
    const onOpenMap = vi.fn();
    renderDetails({ onOpenMap });

    await userEvent.click(screen.getByRole("button", { name: copy.networkGroup.openMap }));

    expect(onOpenMap).toHaveBeenCalledOnce();
  });

  it("hides the open map button while the map of this group is open", () => {
    renderDetails({ canOpenMap: false });

    expect(
      screen.queryByRole("button", { name: copy.networkGroup.openMap }),
    ).not.toBeInTheDocument();
    expect(relatedRows()).not.toHaveLength(0);
  });

  it("previews the most linked groups in their ranked order and leaves the rest out", () => {
    renderDetails();

    expect(relatedRows()).toEqual([
      screen.getByRole("button", { name: relatedName(LINK.lannister) }),
      screen.getByRole("button", { name: relatedName(LINK.tully) }),
      screen.getByRole("button", { name: relatedName(LINK.tyrell) }),
    ]);
    expect(screen.queryByRole("button", { name: relatedName(LINK.frey) })).not.toBeInTheDocument();
  });

  it("selects the clicked related group by its id", async () => {
    const onOpenGroup = vi.fn();
    renderDetails({ onOpenGroup });

    await userEvent.click(screen.getByRole("button", { name: relatedName(LINK.tully) }));

    expect(onOpenGroup).toHaveBeenCalledExactlyOnceWith("cluster:group:tully");
  });

  it("switches to the links tab and focuses it from view all links", async () => {
    renderDetails();

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("networkGroup.related.viewAll", { count: LINKS.length }),
      }),
    );

    const linksTab = screen.getByRole("tab", { name: copy.networkGroup.tabs.links });
    expect(linksTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("tabpanel", { name: copy.networkGroup.tabs.links }),
    ).toBeInTheDocument();
    await waitFor(() => expect(linksTab).toHaveFocus());
  });

  it("lists the members with their local search on the members tab", async () => {
    renderDetails();

    await userEvent.click(
      screen.getByRole("tab", {
        name: translate("networkGroup.tabs.members", { count: MEMBERS.length }),
      }),
    );

    expect(
      screen.getByRole("combobox", {
        name: translate("networkPanel.members.label", { name: GROUP }),
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(MEMBERS.length);
  });

  it("picks the chosen member by its id on the members tab", async () => {
    const onPickCharacter = vi.fn();
    renderDetails({ onPickCharacter });

    await userEvent.click(
      screen.getByRole("tab", {
        name: translate("networkGroup.tabs.members", { count: MEMBERS.length }),
      }),
    );
    await userEvent.click(screen.getByText("Jon"));

    expect(onPickCharacter).toHaveBeenCalledExactlyOnceWith(STARKS.jon.id);
  });

  it("states the pairs inside the group on their own line on the links tab", async () => {
    renderDetails();

    await userEvent.click(screen.getByRole("tab", { name: copy.networkGroup.tabs.links }));

    const links = screen.getByRole("tabpanel", { name: copy.networkGroup.tabs.links });
    expect(
      within(links).getByText(translate("networkGroup.links.internal", { count: INTERNAL_PAIRS })),
    ).toBeInTheDocument();
  });

  it("leaves the inside pairs line out when no pair is inside the group", async () => {
    renderDetails({ internalPairCount: 0 });

    await userEvent.click(screen.getByRole("tab", { name: copy.networkGroup.tabs.links }));

    expect(screen.queryByText((text) => text.startsWith(INTERNAL_PREFIX))).not.toBeInTheDocument();
    expect(linkRows()).not.toHaveLength(0);
  });

  it("lists every neighbor group with its pair count once show all is chosen", async () => {
    renderDetails();

    await userEvent.click(screen.getByRole("tab", { name: copy.networkGroup.tabs.links }));
    await userEvent.click(
      screen.getByRole("button", {
        name: translate("networkPanel.list.showAll", { count: LINKS.length }),
      }),
    );

    expect(linkRows()).toEqual(
      LINKS.map((link) => screen.getByRole("button", { name: linkName(link) })),
    );
  });

  it("opens the clicked group link by its aggregate id", async () => {
    const onOpenAggregate = vi.fn();
    renderDetails({ onOpenAggregate });

    await userEvent.click(screen.getByRole("tab", { name: copy.networkGroup.tabs.links }));
    await userEvent.click(screen.getByRole("button", { name: linkName(LINK.lannister) }));

    expect(onOpenAggregate).toHaveBeenCalledExactlyOnceWith("aggregate:stark:lannister");
  });

  it("says the group has no links on the links tab when it has none", async () => {
    renderDetails({ links: [] });

    await userEvent.click(screen.getByRole("tab", { name: copy.networkGroup.tabs.links }));

    const links = screen.getByRole("tabpanel", { name: copy.networkGroup.tabs.links });
    expect(within(links).getByText(copy.networkGroup.links.empty)).toBeInTheDocument();
    expect(linkRows()).toHaveLength(0);
  });

  it("says the group has no related groups and offers no view all without links", () => {
    renderDetails({ links: [] });

    const overview = screen.getByRole("tabpanel", { name: copy.networkGroup.tabs.overview });
    expect(within(overview).getByText(copy.networkGroup.related.empty)).toBeInTheDocument();
    expect(
      within(overview).queryByRole("button", {
        name: translate("networkGroup.related.viewAll", { count: 0 }),
      }),
    ).not.toBeInTheDocument();
  });
});

const HOUSES = ["hub", "alpha", "beta", "zeta"] as const;

const HOUSE_NAMES: Record<(typeof HOUSES)[number], string> = {
  alpha: "Alpha",
  beta: "Beta",
  hub: "Hub",
  zeta: "Zeta",
};

const NETWORK = makeRelationshipGraph({
  clusters: HOUSES.map((house): CharacterGraphClusterView => ({
    groupType: "family",
    id: house,
    kind: "group",
    name: HOUSE_NAMES[house],
    size: 1,
  })),
  edges: (
    [
      ["hub-01", "hub-02"],
      ["hub-01", "alpha-01"],
      ["hub-01", "beta-01"],
      ["hub-01", "zeta-01"],
      ["hub-02", "zeta-01"],
    ] as const
  ).map(([source, target]) =>
    makeRelationshipGraphEdge({ id: `edge:${source}:${target}`, source, target }),
  ),
  nodes: ["hub-01", "hub-02", "alpha-01", "beta-01", "zeta-01"].map((id) =>
    makeRelationshipGraphNode({ clusterId: id.slice(0, id.indexOf("-")), id, name: id }),
  ),
});

function firstBucket(index: NetworkIndex): NetworkBucket {
  const [bucket] = index.buckets;
  if (bucket === undefined) throw new Error("the network has no groups");
  return bucket;
}

function labelOf(bucket: NetworkBucket): string {
  return bucket.label.kind === "group" && bucket.label.name !== null
    ? bucket.label.name
    : bucket.key;
}

function renderGroupPanel({
  focusBucketId = null,
  grouping = "group",
  onClose = vi.fn(),
}: {
  focusBucketId?: Nullable<string>;
  grouping?: NetworkGrouping;
  onClose?: () => void;
} = {}) {
  const index = buildNetworkIndex({ graph: NETWORK, grouping });
  const bucket = firstBucket(index);
  renderWithProviders(
    <GraphNetworkPanel
      bookId={RELATIONSHIP_FIXTURE.book.id}
      focusBucketId={focusBucketId}
      hasSelection
      index={index}
      isCharacterOnMap={() => true}
      isConnectionOnMap={() => true}
      labelOf={labelOf}
      onClose={onClose}
      onExplore={vi.fn()}
      onExploreAround={vi.fn()}
      onFindPath={vi.fn()}
      onFocusOnMap={vi.fn()}
      onGroupTab={vi.fn()}
      onOpenAggregate={vi.fn()}
      onOpenConnection={vi.fn()}
      onOpenGroup={vi.fn()}
      onOpenGroupMap={vi.fn()}
      onOpenTree={vi.fn()}
      onPickCharacter={vi.fn()}
      onRestoreFocus={vi.fn()}
      panels={{
        active: null,
        onClose: vi.fn(),
        onGroupingChange: vi.fn(),
        onOpen: vi.fn(),
        onRestoreFocus: vi.fn(),
        requestedGrouping: grouping,
      }}
      reader={{ currentPage: null, finishedAt: null, readingStatus: "none" }}
      relationshipActions={{}}
      view={{
        kind: "details",
        target: { bucket, kind: "group", label: labelOf(bucket), tab: "overview" },
      }}
      visibleConnectionIds={new Set()}
      widthClass="wide"
    />,
  );
}

describe("GraphNetworkPanel with a group selected", () => {
  it("heads the panel with the group name, its kind and a close button", () => {
    renderGroupPanel();

    const panel = screen.getByRole("complementary", { name: HOUSE_NAMES.hub });
    expect(
      within(panel).getByRole("heading", { level: 2, name: HOUSE_NAMES.hub }),
    ).toBeInTheDocument();
    expect(within(panel).getByText(copy.networkGroup.kind.group)).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: copy.panel.close })).toBeInTheDocument();
  });

  it.each([
    ["components", copy.networkGroup.kind.components],
    ["importance", copy.networkGroup.kind.importance],
  ] as const)("names the %s grouping as the kind of the group", (grouping, kind) => {
    renderGroupPanel({ grouping });

    expect(screen.getByText(kind)).toBeInTheDocument();
    expect(screen.queryByText(copy.networkGroup.kind.group)).not.toBeInTheDocument();
  });

  it("closes the group panel from its close button", async () => {
    const onClose = vi.fn();
    renderGroupPanel({ onClose });

    await userEvent.click(screen.getByRole("button", { name: copy.panel.close }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("ranks the related groups by linked pairs and keeps the group order on a tie", () => {
    renderGroupPanel();

    expect(relatedRows()).toEqual([
      screen.getByRole("button", {
        name: translate("networkGroup.related.open", { count: 2, name: HOUSE_NAMES.zeta }),
      }),
      screen.getByRole("button", {
        name: translate("networkGroup.related.open", { count: 1, name: HOUSE_NAMES.alpha }),
      }),
      screen.getByRole("button", {
        name: translate("networkGroup.related.open", { count: 1, name: HOUSE_NAMES.beta }),
      }),
    ]);
  });

  it("offers to open the group map while another map or the overview is shown", () => {
    renderGroupPanel({ focusBucketId: "cluster:group:zeta" });

    expect(screen.getByRole("button", { name: copy.networkGroup.openMap })).toBeInTheDocument();
  });

  it("does not offer to open the group map that is already open", () => {
    renderGroupPanel({ focusBucketId: "cluster:group:hub" });

    expect(
      screen.queryByRole("button", { name: copy.networkGroup.openMap }),
    ).not.toBeInTheDocument();
  });
});
