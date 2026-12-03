import type { Nullable } from "@app/shared";

import { MapPinOff } from "lucide-react";
import { createTranslator } from "next-intl";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type { GraphNeighborGroupMember } from "../../model/workspace/graph-neighbor-groups";
import type {
  GraphNeighborRole,
  GraphNeighborTypedRole,
} from "../../model/workspace/graph-neighbor-role";
import type { GraphGroupedConnectionsProps } from "./graph-grouped-connections";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import { toGraphNeighborGroups } from "../../model/workspace/graph-neighbor-groups";
import { toGraphNeighborRoleKey } from "../../model/workspace/graph-neighbor-role";
import { GraphGroupedConnections } from "./graph-grouped-connections";

type Person = {
  disambiguation: Nullable<string>;
  id: string;
  name: string;
  types: readonly RoleType[];
};

type RoleType = keyof typeof CATEGORY_OF;

const copy = messages.relationships.workspace.neighborGroups;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.neighborGroups",
});

const CATEGORY_OF = {
  enemy_of: "conflict",
  friend_of: "social",
  sibling_of: "family",
} as const;

const PEOPLE = {
  arya: { disambiguation: null, id: "arya", name: "Arya Stark", types: ["sibling_of", "enemy_of"] },
  bran: { disambiguation: null, id: "bran", name: "Bran Stark", types: ["sibling_of"] },
  cersei: { disambiguation: "House Lannister", id: "cersei", name: "Cersei", types: ["enemy_of"] },
  davos: { disambiguation: null, id: "davos", name: "Davos", types: ["friend_of"] },
  joffrey: { disambiguation: null, id: "joffrey", name: "Joffrey", types: ["enemy_of"] },
} satisfies Record<string, Person>;

const GROUPS = {
  crowded: groupsOf(Object.values(PEOPLE)),
  single: groupsOf(
    ["arya", "bran", "jon", "rickon", "robb", "sansa"].map((id): Person => ({
      disambiguation: null,
      id,
      name: id,
      types: ["sibling_of"],
    })),
  ),
  small: groupsOf([PEOPLE.arya, PEOPLE.bran, PEOPLE.cersei, PEOPLE.davos]),
};

const META = { icon: MapPinOff, text: "Not on the map" };

const ALL_GROUP_IDS = ["siblings", "social", "conflict"] as const;

function chipOf(role: GraphNeighborTypedRole) {
  return { hint: null, key: toGraphNeighborRoleKey(role), label: role.type, tone: role.category };
}

function groupsOf(people: readonly Person[]) {
  return toGraphNeighborGroups({
    items: people,
    nameOf: (id) => people.find((entry) => entry.id === id)?.name ?? id,
    otherIdOf: (entry) => entry.id,
    rolesOf: (entry) => entry.types.map((type) => roleOf({ id: entry.id, type })),
  });
}

function groupTrigger(groupId: GraphNeighborGroupId) {
  const prefix = `${copy.groups[groupId]}, `;
  return screen.getByRole("button", { name: (name) => name.startsWith(prefix) });
}

function listOf(groupId: GraphNeighborGroupId) {
  return within(screen.getByRole("list", { name: copy.groups[groupId] }));
}

function openGroupIds() {
  return ALL_GROUP_IDS.filter(
    (groupId) => groupTrigger(groupId).getAttribute("aria-expanded") === "true",
  );
}

function renderConnections(props: Partial<GraphGroupedConnectionsProps<Person>> = {}) {
  renderWithProviders(
    <GraphGroupedConnections
      characterCount={5}
      emptyReason="noConnections"
      groups={GROUPS.crowded}
      rowOf={toRow}
      scope="direct"
      {...props}
    />,
  );
}

function roleOf({ id, type }: { id: string; type: RoleType }): GraphNeighborRole {
  return {
    category: CATEGORY_OF[type],
    direction: "symmetric",
    edgeId: `${id}:${type}`,
    kind: "visible",
    manualLabel: null,
    type,
  };
}

function searchField() {
  return screen.getByRole("searchbox", { name: copy.placeholder.direct });
}

function toRow({ item, roles }: GraphNeighborGroupMember<Person>): GraphNeighborRowView {
  return {
    avatarUrl: null,
    chips: roles.flatMap((role) => (role.kind === "hidden" ? [] : [chipOf(role)])),
    disambiguation: item.disambiguation,
    isSelected: false,
    label: `Open ${item.name}`,
    meta: null,
    name: item.name,
    onSelect: vi.fn(),
    searchNames: [item.name],
  };
}

describe("GraphGroupedConnections", () => {
  it.each(["direct", "family"] as const)("titles the %s list with a level 3 heading", (scope) => {
    renderConnections({ scope });

    expect(screen.getByRole("heading", { level: 3, name: copy.titles[scope] })).toBeInTheDocument();
  });

  it.each(["direct", "family"] as const)("labels the %s search by its placeholder", (scope) => {
    renderConnections({ scope });

    expect(screen.getByPlaceholderText(copy.placeholder[scope])).toHaveAccessibleName(
      copy.placeholder[scope],
    );
  });

  it("keeps the overlap explanation off the page until it is asked for", () => {
    renderConnections();

    expect(screen.queryByText(copy.overlapHint)).not.toBeInTheDocument();
  });

  it("opens the overlap explanation in a popover from the icon button", async () => {
    renderConnections();

    await userEvent.click(screen.getByRole("button", { name: copy.overlapHintLabel }));

    expect(await screen.findByRole("dialog", { name: copy.overlapHintLabel })).toHaveTextContent(
      copy.overlapHint,
    );
  });

  it("offers no overlap explanation when there are no groups", () => {
    renderConnections({ groups: [] });

    expect(screen.queryByRole("button", { name: copy.overlapHintLabel })).not.toBeInTheDocument();
  });

  it("opens every group when the groups hold five rows or fewer", () => {
    renderConnections({ groups: GROUPS.small });

    expect(openGroupIds()).toEqual(["siblings", "social", "conflict"]);
  });

  it("opens only the first group when a character in two groups makes six rows", () => {
    renderConnections();

    expect(openGroupIds()).toEqual(["siblings"]);
  });

  it("opens a single group even when it holds more than five rows", () => {
    renderConnections({ groups: GROUPS.single });

    expect(groupTrigger("siblings")).toHaveAttribute("aria-expanded", "true");
  });

  it("toggles one group without touching the others", async () => {
    renderConnections();

    await userEvent.click(groupTrigger("conflict"));

    expect(openGroupIds()).toEqual(["siblings", "conflict"]);
  });

  it("lists a character whose roles fall in two groups in both groups", () => {
    renderConnections({ groups: GROUPS.small });

    expect(listOf("siblings").getByRole("button", { name: "Open Arya Stark" })).toBeInTheDocument();
    expect(listOf("conflict").getByRole("button", { name: "Open Arya Stark" })).toBeInTheDocument();
  });

  it("shows the character count it is given", () => {
    renderConnections({ characterCount: 7 });

    expect(screen.getByText(translate("characterCount", { count: 7 }))).toBeInTheDocument();
  });

  it("finds a character by name regardless of case", async () => {
    renderConnections();

    await userEvent.type(searchField(), "aRYA");

    expect(screen.getAllByRole("button", { name: "Open Arya Stark" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Open Bran Stark" })).not.toBeInTheDocument();
  });

  it("keeps a character in every group of its row when a shown role chip matches", async () => {
    renderConnections();

    await userEvent.type(searchField(), "sibling_of");

    expect(listOf("siblings").getByRole("button", { name: "Open Arya Stark" })).toBeInTheDocument();
    expect(listOf("conflict").getByRole("button", { name: "Open Arya Stark" })).toBeInTheDocument();
  });

  it("drops a character none of whose shown role chips match", async () => {
    renderConnections({ groups: GROUPS.small });
    expect(screen.getByRole("button", { name: "Open Cersei" })).toBeInTheDocument();

    await userEvent.type(searchField(), "sibling_of");

    expect(screen.queryByRole("button", { name: "Open Cersei" })).not.toBeInTheDocument();
  });

  it("keeps every row of a group whose heading matches the query", async () => {
    renderConnections();

    await userEvent.type(searchField(), copy.groups.conflict);

    expect(listOf("conflict").getAllByRole("button")).toHaveLength(3);
    expect(screen.queryByRole("list", { name: copy.groups.siblings })).not.toBeInTheDocument();
  });

  it("opens a closed group that holds a match while searching", async () => {
    renderConnections();

    await userEvent.type(searchField(), "Cersei");

    expect(groupTrigger("conflict")).toHaveAttribute("aria-expanded", "true");
  });

  it("restores the groups opened before the search once the query is cleared", async () => {
    renderConnections();
    await userEvent.click(groupTrigger("siblings"));
    await userEvent.click(groupTrigger("social"));
    await userEvent.type(searchField(), "Arya");

    await userEvent.clear(searchField());

    expect(openGroupIds()).toEqual(["social"]);
  });

  it("explains that nothing matched the query", async () => {
    renderConnections();

    await userEvent.type(searchField(), "Tyrion");

    expect(screen.getByText(copy.noMatch.title, { ignore: "[aria-live]" })).toBeInTheDocument();
    expect(screen.getByText(copy.noMatch.text)).toBeInTheDocument();
  });

  it("leaves the X in the search field as the only way to clear a fruitless search", async () => {
    renderConnections();

    await userEvent.type(searchField(), "Tyrion");

    expect(screen.getAllByLabelText(copy.clearSearch)).toHaveLength(1);
    expect(screen.getByRole("button", { name: copy.clearSearch })).toBeInTheDocument();
    expect(screen.queryByText(copy.clearSearch)).not.toBeInTheDocument();
  });

  it("empties the query from the X and keeps focus in the search field", async () => {
    renderConnections();
    await userEvent.type(searchField(), "Tyrion");

    await userEvent.click(screen.getByRole("button", { name: copy.clearSearch }));

    expect(searchField()).toHaveValue("");
    expect(searchField()).toHaveFocus();
  });

  it("brings back the groups opened before the search from the X", async () => {
    renderConnections();
    await userEvent.click(groupTrigger("social"));
    await userEvent.type(searchField(), "Tyrion");

    await userEvent.click(screen.getByRole("button", { name: copy.clearSearch }));

    expect(openGroupIds()).toEqual(["siblings", "social"]);
  });

  it("empties the query on Escape and keeps focus in the search field", async () => {
    renderConnections();
    await userEvent.type(searchField(), "Tyrion");

    await userEvent.keyboard("{Escape}");

    expect(searchField()).toHaveValue("");
    expect(searchField()).toHaveFocus();
  });

  it("brings back the groups opened before the search on Escape", async () => {
    renderConnections();
    await userEvent.click(groupTrigger("social"));
    await userEvent.type(searchField(), "Cersei");

    await userEvent.keyboard("{Escape}");

    expect(openGroupIds()).toEqual(["siblings", "social"]);
  });

  it("lets Escape through and keeps the open groups while the query is empty", async () => {
    renderConnections();
    await userEvent.click(groupTrigger("social"));
    await userEvent.click(searchField());
    const documentKeyDown = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    document.addEventListener("keydown", documentKeyDown);
    onTestFinished(() => document.removeEventListener("keydown", documentKeyDown));

    await userEvent.keyboard("{Escape}");

    expect(documentKeyDown).toHaveLastReturnedWith(false);
    expect(openGroupIds()).toEqual(["siblings", "social"]);
    expect(searchField()).toHaveFocus();
  });

  it("explains that the character has no connections yet", () => {
    renderConnections({ emptyReason: "noConnections", groups: [] });

    expect(screen.getByText(copy.empty.noConnections.title)).toBeInTheDocument();
    expect(screen.getByText(copy.empty.noConnections.text)).toBeInTheDocument();
  });

  it("says that no connections are available", () => {
    renderConnections({ emptyReason: "unavailable", groups: [] });

    expect(screen.getByText(copy.empty.unavailable.title)).toBeInTheDocument();
  });

  it("names a row button by its label", () => {
    renderConnections();

    expect(screen.getByRole("button", { name: "Open Bran Stark" })).toBeInTheDocument();
  });

  it("names a row that has meta by its label followed by the meta text", () => {
    renderConnections({
      groups: GROUPS.small,
      rowOf: (member) => ({ ...toRow(member), meta: member.otherId === "cersei" ? META : null }),
    });

    expect(screen.getByRole("button", { name: "Open Cersei, Not on the map" })).toBeInTheDocument();
  });

  it("selects the character when its row is clicked", async () => {
    const onSelect = vi.fn();
    renderConnections({ rowOf: (member) => ({ ...toRow(member), onSelect }) });

    await userEvent.click(screen.getByRole("button", { name: "Open Bran Stark" }));

    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("reports the clicked row to onRowActivate", async () => {
    const onRowActivate = vi.fn();
    renderConnections({ onRowActivate });

    await userEvent.click(screen.getByRole("button", { name: "Open Bran Stark" }));

    expect(onRowActivate).toHaveBeenCalledWith(
      expect.objectContaining({
        focus: expect.objectContaining({ groupId: "siblings" }),
        otherId: "bran",
      }),
    );
  });

  it("shows the chips, disambiguation and meta of a row", () => {
    renderConnections({
      groups: GROUPS.small,
      rowOf: (member) => ({ ...toRow(member), meta: member.otherId === "cersei" ? META : null }),
    });

    const row = within(screen.getByRole("button", { name: "Open Cersei, Not on the map" }));
    expect(row.getByText("enemy_of")).toBeInTheDocument();
    expect(row.getByText("House Lannister")).toBeInTheDocument();
    expect(row.getByText(META.text)).toBeInTheDocument();
  });

  it("marks the row of the selected character as current", () => {
    renderConnections({ groups: GROUPS.small, selectedOtherId: "bran" });

    expect(screen.getByRole("button", { current: true })).toHaveAccessibleName("Open Bran Stark");
  });

  it("marks a row whose view is selected as current", () => {
    renderConnections({
      groups: GROUPS.small,
      rowOf: (member) => ({ ...toRow(member), isSelected: member.otherId === "davos" }),
    });

    expect(screen.getByRole("button", { current: true })).toHaveAccessibleName("Open Davos");
  });

  it("restores the open groups from the initial snapshot", () => {
    renderConnections({
      initialSnapshot: { expanded: ["social"], preSearchExpanded: null, query: "" },
    });

    expect(openGroupIds()).toEqual(["social"]);
  });

  it("restores the query from the initial snapshot", () => {
    renderConnections({
      initialSnapshot: { expanded: ["conflict"], preSearchExpanded: ["siblings"], query: "Cersei" },
    });

    expect(searchField()).toHaveValue("Cersei");
    expect(screen.queryByRole("button", { name: "Open Bran Stark" })).not.toBeInTheDocument();
  });

  it("reports the snapshot after a group is toggled", async () => {
    const onSnapshotChange = vi.fn();
    renderConnections({ onSnapshotChange });

    await userEvent.click(groupTrigger("social"));

    expect(onSnapshotChange).toHaveBeenLastCalledWith({
      expanded: ["siblings", "social"],
      preSearchExpanded: null,
      query: "",
    });
  });

  it("reports the snapshot while the query is typed", async () => {
    const onSnapshotChange = vi.fn();
    renderConnections({ onSnapshotChange });

    await userEvent.type(searchField(), "Cersei");

    expect(onSnapshotChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ expanded: ["conflict"], query: "Cersei" }),
    );
  });
});
