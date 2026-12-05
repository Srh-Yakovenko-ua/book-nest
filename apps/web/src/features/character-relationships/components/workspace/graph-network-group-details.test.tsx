import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkGroupTab } from "../../model/workspace/graph-network-panel-memory";
import type {
  GraphNetworkGroupLinkItem,
  GraphNetworkGroupRelated,
} from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { GraphNetworkGroupDetails } from "./graph-network-group-details";
import { GraphNetworkGroupSummary } from "./graph-network-group-summary";

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const GROUP = "House Stark";

const STARKS = {
  arya: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000001", name: "Arya" }),
  bran: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000002", name: "Bran" }),
  jon: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000003", name: "Jon" }),
  rickon: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000004", name: "Rickon" }),
  sansa: makeRelationshipGraphNode({ id: "0b0b0b0b-0000-4000-8000-000000000005", name: "Sansa" }),
};

const MEMBERS: GraphNetworkGroupMember[] = [
  { isOffMap: false, node: STARKS.sansa },
  { isOffMap: false, node: STARKS.arya },
  { isOffMap: false, node: STARKS.jon },
  { isOffMap: false, node: STARKS.bran },
  { isOffMap: false, node: STARKS.rickon },
];

const RELATED_GROUPS = {
  frey: { aggregateId: "aggregate:stark:frey", label: "House Frey", memberCount: 6, pairCount: 1 },
  lannister: {
    aggregateId: "aggregate:stark:lannister",
    label: "House Lannister",
    memberCount: 12,
    pairCount: 5,
  },
  tully: {
    aggregateId: "aggregate:stark:tully",
    label: "House Tully",
    memberCount: 8,
    pairCount: 3,
  },
  tyrell: {
    aggregateId: "aggregate:stark:tyrell",
    label: "House Tyrell",
    memberCount: 4,
    pairCount: 2,
  },
} satisfies Record<string, GraphNetworkGroupLinkItem>;

const UNGROUPED = { aggregateId: "aggregate:stark:ungrouped", pairCount: 4 };

const RELATED: GraphNetworkGroupRelated = {
  groups: [RELATED_GROUPS.lannister, RELATED_GROUPS.tully],
  ungrouped: UNGROUPED,
};

const FOUR_RELATED: GraphNetworkGroupRelated = {
  groups: [
    RELATED_GROUPS.lannister,
    RELATED_GROUPS.tully,
    RELATED_GROUPS.tyrell,
    RELATED_GROUPS.frey,
  ],
  ungrouped: null,
};

const TAB = {
  links: translate("networkGroup.tabs.links", { count: 2 }),
  members: translate("networkGroup.tabs.members", { count: 5 }),
};

const SHOW_ALL_PREFIX = copy.networkPanel.list.showAll.slice(
  0,
  copy.networkPanel.list.showAll.indexOf("{"),
);

function FocusedGroup({
  initialTab = "members",
  onTabChange,
  ...overrides
}: Partial<Omit<ComponentProps<typeof GraphNetworkGroupDetails>, "tab">> & {
  initialTab?: GraphNetworkGroupTab;
}) {
  const [tab, setTab] = useState(initialTab);

  return (
    <GraphNetworkGroupDetails
      isPartial={false}
      kind="group"
      members={MEMBERS}
      onListChange={vi.fn()}
      onOpenAggregate={vi.fn()}
      onOpenMember={vi.fn()}
      related={RELATED}
      restored={null}
      {...overrides}
      onTabChange={(next) => {
        onTabChange?.(next);
        setTab(next);
      }}
      tab={tab}
    />
  );
}

function linkContext(link: GraphNetworkGroupLinkItem): string {
  return translate("networkGroup.linkContext", {
    members: link.memberCount,
    pairs: link.pairCount,
  });
}

function relatedName(link: GraphNetworkGroupLinkItem): (accessibleName: string) => boolean {
  return rowName({ context: linkContext(link), name: link.label });
}

function relatedRow(link: GraphNetworkGroupLinkItem): HTMLElement {
  return screen.getByRole("button", { name: relatedName(link) });
}

function renderFocused(overrides: ComponentProps<typeof FocusedGroup> = {}) {
  renderWithProviders(<FocusedGroup {...overrides} />);
}

function renderSummary(overrides: Partial<ComponentProps<typeof GraphNetworkGroupSummary>> = {}) {
  renderWithProviders(
    <GraphNetworkGroupSummary
      isPartial={false}
      kind="group"
      members={MEMBERS}
      name={GROUP}
      onOpenAggregate={vi.fn()}
      onOpenMap={vi.fn()}
      onOpenMembers={vi.fn()}
      onPickCharacter={vi.fn()}
      related={RELATED}
      restored={null}
      {...overrides}
    />,
  );
}

function rowName({
  context,
  name,
}: {
  context: string;
  name: string;
}): (accessibleName: string) => boolean {
  return (accessibleName) => accessibleName.startsWith(name) && accessibleName.endsWith(context);
}

function ungroupedRow(): HTMLElement {
  return screen.getByRole("button", {
    name: rowName({
      context: translate("networkGroup.pairs", { count: UNGROUPED.pairCount }),
      name: copy.networkGroup.related.ungrouped,
    }),
  });
}

describe("GraphNetworkGroupDetails", () => {
  it("offers exactly the characters and the related groups tabs", () => {
    renderFocused();

    const tabs = within(screen.getByRole("tablist", { name: copy.networkGroup.tabs.label }));
    expect(tabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      TAB.members,
      TAB.links,
    ]);
  });

  it("counts only the real groups on the related groups tab", () => {
    renderFocused({ related: { groups: [RELATED_GROUPS.tully], ungrouped: UNGROUPED } });

    expect(
      screen.getByRole("tab", { name: translate("networkGroup.tabs.links", { count: 1 }) }),
    ).toBeInTheDocument();
  });

  it("lists every group member on the characters tab", () => {
    renderFocused();

    expect(screen.getByRole("tab", { name: TAB.members })).toHaveAttribute("aria-selected", "true");
    const members = within(screen.getByRole("tabpanel", { name: TAB.members }));
    expect(members.getAllByRole("button")).toEqual([
      members.getByRole("button", { name: STARKS.sansa.displayName }),
      members.getByRole("button", { name: STARKS.arya.displayName }),
      members.getByRole("button", { name: STARKS.jon.displayName }),
      members.getByRole("button", { name: STARKS.bran.displayName }),
      members.getByRole("button", { name: STARKS.rickon.displayName }),
    ]);
  });

  it("switches to the related groups tab without opening anything else", async () => {
    const onOpenAggregate = vi.fn();
    const onOpenMember = vi.fn();
    const onTabChange = vi.fn();
    renderFocused({ onOpenAggregate, onOpenMember, onTabChange });

    await userEvent.click(screen.getByRole("tab", { name: TAB.links }));

    expect(onTabChange).toHaveBeenCalledExactlyOnceWith("links");
    expect(onOpenAggregate).not.toHaveBeenCalled();
    expect(onOpenMember).not.toHaveBeenCalled();
  });

  it("lists the related groups with their size and pair counts and then the ungrouped characters", () => {
    renderFocused({ initialTab: "links" });

    const links = within(screen.getByRole("tabpanel", { name: TAB.links }));
    expect(links.getAllByRole("button")).toEqual([
      relatedRow(RELATED_GROUPS.lannister),
      relatedRow(RELATED_GROUPS.tully),
      ungroupedRow(),
    ]);
    const lannister = within(relatedRow(RELATED_GROUPS.lannister));
    expect(lannister.getByText(RELATED_GROUPS.lannister.label)).toBeInTheDocument();
    expect(
      lannister.getByText(translate("networkGroup.linkContext", { members: 12, pairs: 5 })),
    ).toBeInTheDocument();
  });

  it("shows only the pair count on the ungrouped characters row", () => {
    renderFocused({ initialTab: "links" });

    const ungrouped = within(ungroupedRow());
    expect(ungrouped.getByText(copy.networkGroup.related.ungrouped)).toBeInTheDocument();
    expect(ungrouped.getByText(translate("networkGroup.pairs", { count: 4 }))).toBeInTheDocument();
  });

  it.each([
    {
      aggregateId: RELATED_GROUPS.tully.aggregateId,
      row: () => relatedRow(RELATED_GROUPS.tully),
      target: "a related group",
    },
    { aggregateId: UNGROUPED.aggregateId, row: ungroupedRow, target: "the ungrouped characters" },
  ])(
    "opens the pairs with $target by its aggregate id and remembers that row",
    async ({ aggregateId, row }) => {
      const onOpenAggregate = vi.fn();
      renderFocused({ initialTab: "links", onOpenAggregate });

      await userEvent.click(row());

      expect(onOpenAggregate).toHaveBeenCalledExactlyOnceWith({
        aggregateId,
        list: expect.objectContaining({ rowKey: aggregateId }),
      });
    },
  );

  it("says the group has no related groups when it has none", () => {
    renderFocused({ initialTab: "links", related: { groups: [], ungrouped: null } });

    expect(
      screen.getByText(translate("networkGroup.related.empty", { kind: "group" })),
    ).toBeInTheDocument();
  });

  it.each(["members", "links"] as const)(
    "shows no stat cards and no pairs inside the group on the %s tab",
    (initialTab) => {
      renderFocused({ initialTab });

      expect(screen.queryByRole("region")).not.toBeInTheDocument();
      expect(screen.queryByText(/[ув]середині/i)).not.toBeInTheDocument();
    },
  );
});

describe("GraphNetworkGroupSummary", () => {
  it("shows the group without tabs", () => {
    renderSummary();

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it.each([
    { action: copy.networkGroup.openMap, kind: "group", other: copy.networkGroup.viewMembers },
    { action: copy.networkGroup.viewMembers, kind: "ungrouped", other: copy.networkGroup.openMap },
  ] as const)(
    "names the main action of a $kind bucket and runs it",
    async ({ action, kind, other }) => {
      const onOpenMap = vi.fn();
      renderSummary({ kind, onOpenMap });

      await userEvent.click(screen.getByRole("button", { name: action }));

      expect(onOpenMap).toHaveBeenCalledOnce();
      expect(screen.queryByRole("button", { name: other })).not.toBeInTheDocument();
    },
  );

  it("previews the first three characters in the order given", () => {
    renderSummary();

    const region = within(screen.getByRole("region", { name: copy.networkGroup.members.title }));
    const characters = within(region.getByRole("list"));
    expect(characters.getAllByRole("button")).toEqual([
      characters.getByRole("button", { name: STARKS.sansa.displayName }),
      characters.getByRole("button", { name: STARKS.arya.displayName }),
      characters.getByRole("button", { name: STARKS.jon.displayName }),
    ]);
  });

  it("opens the full character list from all characters", async () => {
    const onOpenMembers = vi.fn();
    const onPickCharacter = vi.fn();
    renderSummary({ onOpenMembers, onPickCharacter });
    const all = screen.getByRole("button", {
      name: translate("networkGroup.members.allLabel", { count: 5, kind: "group", name: GROUP }),
    });

    expect(all).toHaveTextContent(translate("networkGroup.members.all", { count: 5 }));
    await userEvent.click(all);

    expect(onOpenMembers).toHaveBeenCalledOnce();
    expect(onPickCharacter).not.toHaveBeenCalled();
  });

  it("names all characters of the ungrouped bucket without a group name", () => {
    renderSummary({ kind: "ungrouped" });

    expect(
      screen.getByRole("button", {
        name: translate("networkGroup.members.allLabel", {
          count: 5,
          kind: "ungrouped",
          name: GROUP,
        }),
      }),
    ).toHaveTextContent(translate("networkGroup.members.all", { count: 5 }));
  });

  it("picks a previewed character by its id", async () => {
    const onPickCharacter = vi.fn();
    renderSummary({ onPickCharacter });

    await userEvent.click(screen.getByRole("button", { name: STARKS.arya.displayName }));

    expect(onPickCharacter).toHaveBeenCalledExactlyOnceWith(STARKS.arya.id);
  });

  it("opens the pairs with a related group by its aggregate id", async () => {
    const onOpenAggregate = vi.fn();
    renderSummary({ onOpenAggregate });

    await userEvent.click(relatedRow(RELATED_GROUPS.tully));

    expect(onOpenAggregate).toHaveBeenCalledExactlyOnceWith({
      aggregateId: RELATED_GROUPS.tully.aggregateId,
      list: expect.objectContaining({ rowKey: RELATED_GROUPS.tully.aggregateId }),
    });
  });

  it("keeps the ungrouped characters inside the related groups section", () => {
    renderSummary();

    const related = screen.getByRole("region", { name: copy.networkGroup.related.title });
    expect(related).toContainElement(ungroupedRow());
    expect(related).toContainElement(relatedRow(RELATED_GROUPS.lannister));
  });

  it("offers no show all for three related groups and the ungrouped characters", () => {
    renderSummary({
      related: {
        groups: [RELATED_GROUPS.lannister, RELATED_GROUPS.tully, RELATED_GROUPS.tyrell],
        ungrouped: UNGROUPED,
      },
    });

    expect(
      screen.queryByRole("button", { name: (name) => name.startsWith(SHOW_ALL_PREFIX) }),
    ).not.toBeInTheDocument();
    expect(ungroupedRow()).toBeInTheDocument();
  });

  it("previews three of four related groups and offers to show all four", () => {
    renderSummary({ related: FOUR_RELATED });

    expect(
      screen.getByRole("button", { name: translate("networkPanel.list.showAll", { count: 4 }) }),
    ).toBeInTheDocument();
    expect(relatedRow(RELATED_GROUPS.tyrell)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: relatedName(RELATED_GROUPS.frey) }),
    ).not.toBeInTheDocument();
  });

  it("lists every related group once show all is chosen", async () => {
    renderSummary({ related: FOUR_RELATED });

    await userEvent.click(
      screen.getByRole("button", { name: translate("networkPanel.list.showAll", { count: 4 }) }),
    );

    expect(relatedRow(RELATED_GROUPS.frey)).toBeInTheDocument();
  });

  it("keeps the status region in place and fills it once show all is chosen", async () => {
    renderSummary({ related: FOUR_RELATED });
    const region = screen.getByRole("status");

    expect(region).toBeEmptyDOMElement();

    await userEvent.click(
      screen.getByRole("button", { name: translate("networkPanel.list.showAll", { count: 4 }) }),
    );

    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(translate("networkPanel.list.total.groups", { total: 4 }));
    expect(region).toHaveClass("sr-only");
  });

  it("shows the found count in the same status region while searching and visually hides the total once cleared", async () => {
    renderSummary({ related: FOUR_RELATED });
    const region = screen.getByRole("status");
    await userEvent.click(
      screen.getByRole("button", { name: translate("networkPanel.list.showAll", { count: 4 }) }),
    );
    const search = screen.getByRole("searchbox", { name: copy.networkGroup.related.search });

    await userEvent.type(search, RELATED_GROUPS.tully.label);

    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(
      translate("networkPanel.list.found.groups", { matches: 1, total: 4 }),
    );
    expect(region).not.toHaveClass("sr-only");

    await userEvent.clear(search);

    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent(translate("networkPanel.list.total.groups", { total: 4 }));
    expect(region).toHaveClass("sr-only");
  });
});
