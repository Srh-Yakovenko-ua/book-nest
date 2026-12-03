import { describe, expect, it } from "vitest";

import type { GraphNeighborGroupId } from "./graph-neighbor-group-config";
import type {
  GraphNeighborGroupShape,
  GraphNeighborGroupsSnapshot,
} from "./graph-neighbor-group-state";

import {
  countGraphNeighborMembers,
  filterGraphNeighborGroups,
  toDefaultGraphNeighborGroupsSnapshot,
  toGraphNeighborGroupsRetracked,
  toGraphNeighborGroupsTracked,
  toGraphNeighborQuerySnapshot,
  toGraphNeighborReconciledSnapshot,
  toGraphNeighborToggledSnapshot,
} from "./graph-neighbor-group-state";

type Person = {
  name: string;
  otherId: string;
  roles: readonly string[];
};

const GROUP_LABEL = new Map<GraphNeighborGroupId, string>([
  ["conflict", "Conflict"],
  ["parents", "Parents"],
  ["siblings", "Siblings"],
]);

const PEOPLE: readonly GraphNeighborGroupShape<Person>[] = [
  { id: "parents", members: [person("Anna", "Mother"), person("Boris", "Father")] },
  { id: "siblings", members: [person("Zoë", "Sister")] },
  { id: "conflict", members: [person("Anna", "Rival"), person("Dmytro", "Enemy")] },
];

const BROWSING: GraphNeighborGroupsSnapshot = {
  expanded: ["siblings"],
  preSearchExpanded: null,
  query: "",
};

describe("toDefaultGraphNeighborGroupsSnapshot", () => {
  it("opens a lone group even when it holds more than five rows", () => {
    const groups = [group("siblings", "a", "b", "c", "d", "e", "f", "g")];

    expect(toDefaultGraphNeighborGroupsSnapshot(groups).expanded).toEqual(["siblings"]);
  });

  it("opens every group while the membership rows total five", () => {
    const groups = [
      group("parents", "anna", "boris"),
      group("siblings", "clara"),
      group("conflict", "anna", "dmytro"),
    ];

    expect(openIds(toDefaultGraphNeighborGroupsSnapshot(groups))).toEqual([
      "conflict",
      "parents",
      "siblings",
    ]);
  });

  it("counts a character listed in two groups as two rows", () => {
    const groups = [
      group("parents", "anna", "boris", "clara"),
      group("conflict", "anna", "boris", "clara"),
    ];

    expect(toDefaultGraphNeighborGroupsSnapshot(groups).expanded).toEqual(["parents"]);
  });

  it("opens only the first group in order once the membership rows exceed five", () => {
    const groups = [
      group("parents", "anna", "boris"),
      group("siblings", "clara", "dmytro"),
      group("conflict", "olena", "petro"),
    ];

    expect(toDefaultGraphNeighborGroupsSnapshot(groups).expanded).toEqual(["parents"]);
  });

  it("starts without a query and without remembered pre-search groups", () => {
    expect(toDefaultGraphNeighborGroupsSnapshot([group("parents", "anna")])).toEqual({
      expanded: ["parents"],
      preSearchExpanded: null,
      query: "",
    });
  });

  it("opens nothing when there are no groups", () => {
    expect(toDefaultGraphNeighborGroupsSnapshot([]).expanded).toEqual([]);
  });
});

describe("countGraphNeighborMembers", () => {
  it("counts each character once however many groups list it", () => {
    const groups = [
      group("parents", "anna", "boris"),
      group("conflict", "anna", "dmytro"),
      group("siblings", "clara"),
    ];

    expect(countGraphNeighborMembers(groups)).toBe(4);
  });

  it("counts nothing for no groups", () => {
    expect(countGraphNeighborMembers([])).toBe(0);
  });
});

describe("filterGraphNeighborGroups", () => {
  it.each(["", "   "])("returns the original groups for the query %j", (query) => {
    expect(matchesOf(query)).toBe(PEOPLE);
  });

  it("keeps a person matched by name in every group they appear in", () => {
    expect(rowsOf(matchesOf("anna"))).toEqual([
      { id: "parents", otherIds: ["anna"] },
      { id: "conflict", otherIds: ["anna"] },
    ]);
  });

  it.each(["  ANNA  ", "aNnA"])("ignores surrounding spaces and letter case in %j", (query) => {
    expect(rowsOf(matchesOf(query))).toEqual([
      { id: "parents", otherIds: ["anna"] },
      { id: "conflict", otherIds: ["anna"] },
    ]);
  });

  it.each(["zoe", "ZOË"])("ignores Latin diacritics in the name for %j", (query) => {
    expect(rowsOf(matchesOf(query))).toEqual([{ id: "siblings", otherIds: ["zoë"] }]);
  });

  it("ignores Latin diacritics typed into the query", () => {
    const groups: GraphNeighborGroupShape<Person>[] = [
      { id: "siblings", members: [person("Zoe", "Sister")] },
    ];

    expect(rowsOf(matchesOf("Zoë", groups))).toEqual([{ id: "siblings", otherIds: ["zoe"] }]);
  });

  it("keeps a Cyrillic letter with a mark distinct from the bare letter", () => {
    const groups: GraphNeighborGroupShape<Person>[] = [
      { id: "siblings", members: [person("Йосип", "Brother")] },
    ];

    expect(matchesOf("иосип", groups)).toEqual([]);
  });

  it("matches a person by the role label shown in that group only", () => {
    expect(rowsOf(matchesOf("rival"))).toEqual([{ id: "conflict", otherIds: ["anna"] }]);
  });

  it("keeps every member of a group whose heading matches", () => {
    expect(rowsOf(matchesOf("parent"))).toEqual([{ id: "parents", otherIds: ["anna", "boris"] }]);
  });

  it("drops the groups without a match", () => {
    expect(rowsOf(matchesOf("boris"))).toEqual([{ id: "parents", otherIds: ["boris"] }]);
  });

  it("returns no groups when nothing matches", () => {
    expect(matchesOf("xenia")).toEqual([]);
  });
});

describe("toGraphNeighborQuerySnapshot", () => {
  it("opens exactly the groups that match a new query", () => {
    const searching = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents", "conflict"],
      query: "an",
      snapshot: BROWSING,
    });

    expect(openIds(searching)).toEqual(["conflict", "parents"]);
  });

  it("remembers the groups that were open before the search", () => {
    const searching = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents", "conflict"],
      query: "an",
      snapshot: BROWSING,
    });

    expect(searching.preSearchExpanded).toEqual(["siblings"]);
  });

  it("keeps the groups open before the search while the query grows", () => {
    const first = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents", "conflict"],
      query: "a",
      snapshot: BROWSING,
    });
    const toggled = toGraphNeighborToggledSnapshot({
      groupId: "parents",
      isOpen: false,
      snapshot: first,
    });

    const second = toGraphNeighborQuerySnapshot({
      matchingIds: ["conflict"],
      query: "an",
      snapshot: toggled,
    });

    expect(second).toEqual({
      expanded: ["conflict"],
      preSearchExpanded: ["siblings"],
      query: "an",
    });
  });

  it("restores the groups open before the search once the query is cleared", () => {
    const searching = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents", "conflict"],
      query: "an",
      snapshot: BROWSING,
    });

    const cleared = toGraphNeighborQuerySnapshot({
      matchingIds: [],
      query: "",
      snapshot: searching,
    });

    expect(cleared).toEqual({ expanded: ["siblings"], preSearchExpanded: null, query: "" });
  });

  it("treats a query of spaces as a cleared search", () => {
    const searching = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents"],
      query: "an",
      snapshot: BROWSING,
    });

    const spaces = toGraphNeighborQuerySnapshot({
      matchingIds: ["parents", "siblings", "conflict"],
      query: "   ",
      snapshot: searching,
    });

    expect(spaces).toMatchObject({ expanded: ["siblings"], preSearchExpanded: null });
  });
});

describe("toGraphNeighborToggledSnapshot", () => {
  it("opens one group and leaves the open ones open", () => {
    const opened = toGraphNeighborToggledSnapshot({
      groupId: "conflict",
      isOpen: true,
      snapshot: { expanded: ["parents"], preSearchExpanded: null, query: "" },
    });

    expect(openIds(opened)).toEqual(["conflict", "parents"]);
  });

  it("closes one group and leaves the other open groups open", () => {
    const closed = toGraphNeighborToggledSnapshot({
      groupId: "siblings",
      isOpen: false,
      snapshot: {
        expanded: ["parents", "siblings", "conflict"],
        preSearchExpanded: null,
        query: "",
      },
    });

    expect(openIds(closed)).toEqual(["conflict", "parents"]);
  });

  it("lists a group that is opened twice only once", () => {
    const reopened = toGraphNeighborToggledSnapshot({
      groupId: "parents",
      isOpen: true,
      snapshot: { expanded: ["parents"], preSearchExpanded: null, query: "" },
    });

    expect(reopened.expanded).toEqual(["parents"]);
  });

  it("keeps the query and the pre-search groups while searching", () => {
    const toggled = toGraphNeighborToggledSnapshot({
      groupId: "parents",
      isOpen: true,
      snapshot: { expanded: ["conflict"], preSearchExpanded: ["siblings"], query: "an" },
    });

    expect(toggled).toMatchObject({ preSearchExpanded: ["siblings"], query: "an" });
  });
});

describe("toGraphNeighborReconciledSnapshot", () => {
  it("drops gone groups from the open and the pre-search groups and keeps the query", () => {
    const snapshot: GraphNeighborGroupsSnapshot = {
      expanded: ["parents", "conflict"],
      preSearchExpanded: ["siblings", "conflict"],
      query: "an",
    };

    const reconciled = toGraphNeighborReconciledSnapshot({
      groups: [group("parents", "anna"), group("siblings", "clara")],
      snapshot,
    });

    expect(reconciled).toEqual({
      expanded: ["parents"],
      preSearchExpanded: ["siblings"],
      query: "an",
    });
  });

  it("leaves a group that appears later collapsed", () => {
    const reconciled = toGraphNeighborReconciledSnapshot({
      groups: [group("parents", "anna"), group("conflict", "dmytro")],
      snapshot: { expanded: ["parents"], preSearchExpanded: null, query: "" },
    });

    expect(reconciled.expanded).toEqual(["parents"]);
  });

  it("keeps no pre-search groups while no search is active", () => {
    const reconciled = toGraphNeighborReconciledSnapshot({
      groups: [group("parents", "anna")],
      snapshot: { expanded: ["parents"], preSearchExpanded: null, query: "" },
    });

    expect(reconciled.preSearchExpanded).toBeNull();
  });
});

describe("toGraphNeighborGroupsTracked", () => {
  it("applies the default open rule when nothing is remembered", () => {
    const tracked = toGraphNeighborGroupsTracked({
      groups: [group("parents", "a", "b", "c"), group("conflict", "d", "e", "f")],
      snapshot: null,
    });

    expect(tracked.snapshot).toEqual({ expanded: ["parents"], preSearchExpanded: null, query: "" });
  });

  it("restores a remembered snapshot over the default rule, without groups that are gone", () => {
    const tracked = toGraphNeighborGroupsTracked({
      groups: [group("parents", "a", "b", "c"), group("conflict", "d", "e", "f")],
      snapshot: { expanded: ["siblings", "conflict"], preSearchExpanded: null, query: "di" },
    });

    expect(tracked.snapshot).toEqual({
      expanded: ["conflict"],
      preSearchExpanded: null,
      query: "di",
    });
  });
});

describe("toGraphNeighborGroupsRetracked", () => {
  it("returns the same state while the group ids stay the same", () => {
    const tracked = toGraphNeighborGroupsTracked({
      groups: [group("parents", "anna")],
      snapshot: null,
    });

    const regrouped = toGraphNeighborGroupsRetracked({
      groups: [group("parents", "anna", "boris")],
      tracked,
    });

    expect(regrouped).toBe(tracked);
  });

  it("applies the default open rule when the first groups arrive after an empty start", () => {
    const empty = toGraphNeighborGroupsTracked({ groups: [], snapshot: null });

    const arrived = toGraphNeighborGroupsRetracked({
      groups: [group("parents", "anna"), group("conflict", "dmytro")],
      tracked: empty,
    });

    expect(openIds(arrived.snapshot)).toEqual(["conflict", "parents"]);
  });

  it("keeps the opened groups and leaves a group added by a filter collapsed", () => {
    const initial = toGraphNeighborGroupsTracked({
      groups: [group("parents", "a", "b", "c"), group("siblings", "d", "e", "f")],
      snapshot: null,
    });
    const opened = {
      ...initial,
      snapshot: toGraphNeighborToggledSnapshot({
        groupId: "siblings",
        isOpen: true,
        snapshot: initial.snapshot,
      }),
    };

    const regrouped = toGraphNeighborGroupsRetracked({
      groups: [
        group("parents", "a", "b", "c"),
        group("siblings", "d", "e", "f"),
        group("conflict", "g"),
      ],
      tracked: opened,
    });

    expect(openIds(regrouped.snapshot)).toEqual(["parents", "siblings"]);
  });

  it("never reapplies the default open rule after the first groups", () => {
    const initial = toGraphNeighborGroupsTracked({
      groups: [group("parents", "a", "b", "c"), group("siblings", "d", "e", "f")],
      snapshot: null,
    });

    const regrouped = toGraphNeighborGroupsRetracked({
      groups: [group("siblings", "d", "e")],
      tracked: initial,
    });

    expect(regrouped.snapshot.expanded).toEqual([]);
  });

  it("leaves groups collapsed when they come back after the list was empty", () => {
    const initial = toGraphNeighborGroupsTracked({
      groups: [group("parents", "anna")],
      snapshot: null,
    });
    const emptied = toGraphNeighborGroupsRetracked({ groups: [], tracked: initial });

    const restored = toGraphNeighborGroupsRetracked({
      groups: [group("parents", "anna")],
      tracked: emptied,
    });

    expect(restored.snapshot.expanded).toEqual([]);
  });

  it("keeps the query and prunes the gone groups across a depth change during a search", () => {
    const initial = toGraphNeighborGroupsTracked({
      groups: [
        group("parents", "a", "b", "c"),
        group("siblings", "d", "e", "f"),
        group("conflict", "g"),
      ],
      snapshot: null,
    });
    const browsing = toGraphNeighborToggledSnapshot({
      groupId: "conflict",
      isOpen: true,
      snapshot: initial.snapshot,
    });
    const searching = {
      ...initial,
      snapshot: toGraphNeighborQuerySnapshot({
        matchingIds: ["siblings"],
        query: "an",
        snapshot: browsing,
      }),
    };

    const regrouped = toGraphNeighborGroupsRetracked({
      groups: [group("parents", "a", "b", "c"), group("siblings", "d", "e", "f")],
      tracked: searching,
    });

    expect(regrouped.snapshot).toEqual({
      expanded: ["siblings"],
      preSearchExpanded: ["parents"],
      query: "an",
    });
  });
});

function group(
  id: GraphNeighborGroupId,
  ...otherIds: string[]
): GraphNeighborGroupShape<{ otherId: string }> {
  return { id, members: otherIds.map((otherId) => ({ otherId })) };
}

function matchesOf(
  query: string,
  groups: readonly GraphNeighborGroupShape<Person>[] = PEOPLE,
): readonly GraphNeighborGroupShape<Person>[] {
  return filterGraphNeighborGroups({
    groupLabelOf: (groupId) => GROUP_LABEL.get(groupId) ?? groupId,
    groups,
    query,
    textsOf: (member) => [member.name, ...member.roles],
  });
}

function openIds(snapshot: GraphNeighborGroupsSnapshot): GraphNeighborGroupId[] {
  return [...snapshot.expanded].sort();
}

function person(name: string, role: string): Person {
  return { name, otherId: name.toLowerCase(), roles: [role] };
}

function rowsOf(groups: readonly GraphNeighborGroupShape<Person>[]) {
  return groups.map((entry) => ({
    id: entry.id,
    otherIds: entry.members.map((member) => member.otherId),
  }));
}
