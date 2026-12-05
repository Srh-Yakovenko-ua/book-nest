import type { Nullable } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type {
  GraphNetworkFocusList,
  GraphNetworkFocusLists,
  GraphNetworkFocusMemory,
  GraphNetworkGroupEntry,
} from "./graph-network-focus-memory";
import type {
  GraphNetworkListSnapshot,
  GraphNetworkPanelEntry,
} from "./graph-network-panel-memory";

import {
  createGraphNetworkFocusLists,
  createGraphNetworkFocusMemory,
  leaveGraphNetworkFocus,
  reconcileGraphNetworkFocusLists,
  recordGraphNetworkFocusList,
  settleGraphNetworkFocusRestore,
} from "./graph-network-focus-memory";

type NorthSnapshotInput = { scope?: string; selection: Nullable<GraphNetworkPanelEntry> };

const IDENTITY = {
  current: JSON.stringify(["book-witcher", "reader:120", [], []]),
  otherFilters: JSON.stringify(["book-witcher", "reader:120", ["group:north"], []]),
} as const;

const FOCUS = { north: "group:north", south: "group:south" } as const;

const PANEL_SCOPE = {
  north: JSON.stringify(["network", "book-witcher", "reader:120", "cluster:group:north"]),
  overview: JSON.stringify(["network", "book-witcher", "reader:120", null]),
  south: JSON.stringify(["network", "book-witcher", "reader:120", "cluster:group:south"]),
} as const;

const GROUP = {
  northLinks: { id: "cluster:group:north", kind: "group", tab: "links" },
  northMembers: { id: "cluster:group:north", kind: "group", tab: "members" },
  southMembers: { id: "cluster:group:south", kind: "group", tab: "members" },
} satisfies Record<string, GraphNetworkGroupEntry>;

const SELECTION = {
  geralt: { id: "geralt", kind: "character" },
  ...GROUP,
} satisfies Record<string, GraphNetworkPanelEntry>;

const LIST = {
  links: { expanded: true, limit: 40, query: "temer", rowKey: "", scrollTop: 0 },
  members: { expanded: true, limit: 80, query: "", rowKey: "geralt", scrollTop: 320 },
} satisfies Record<string, GraphNetworkListSnapshot>;

describe("leaveGraphNetworkFocus", () => {
  it("remembers the selection a focus was left with through history", () => {
    const memory = leave({ from: FOCUS.north, selection: SELECTION.northLinks, to: null });

    expect(memory.snapshots).toEqual({ [FOCUS.north]: { selection: SELECTION.northLinks } });
  });

  it("remembers the selection a focus was left with through explicit navigation", () => {
    const memory = leave({
      from: FOCUS.north,
      selection: SELECTION.geralt,
      to: FOCUS.south,
      via: "explicit",
    });

    expect(memory.snapshots).toEqual({ [FOCUS.north]: { selection: SELECTION.geralt } });
  });

  it("remembers a closed panel as no selection", () => {
    const memory = leave({ from: FOCUS.north, selection: null, to: null });

    expect(memory.snapshots).toEqual({ [FOCUS.north]: { selection: null } });
  });

  it("remembers nothing when the overview is left", () => {
    const memory = leave({ from: null, selection: SELECTION.northMembers, to: FOCUS.north });

    expect(memory.snapshots).toEqual({});
  });

  it("changes nothing while the focus stays the same", () => {
    const memory = remembered({ selection: SELECTION.northLinks });

    expect(leave({ from: FOCUS.north, memory, to: FOCUS.north, via: "explicit" })).toBe(memory);
  });

  it("waits to restore a focus entered through history after it was left", () => {
    const memory = leave({
      from: null,
      memory: remembered({ selection: SELECTION.northLinks }),
      to: FOCUS.north,
    });

    expect(memory.restore).toEqual({ focusKey: FOCUS.north, kind: "pending" });
  });

  it("never restores a focus entered explicitly", () => {
    const memory = leave({
      from: null,
      memory: remembered({ selection: SELECTION.northLinks }),
      to: FOCUS.north,
      via: "explicit",
    });

    expect(memory.restore).toEqual({ kind: "none" });
  });

  it("has nothing to restore for a focus that was never left", () => {
    const memory = leave({
      from: null,
      memory: remembered({ selection: SELECTION.northLinks }),
      to: FOCUS.south,
    });

    expect(memory.restore).toEqual({ kind: "none" });
  });

  it("has nothing to restore once the map was reset", () => {
    const memory = leave({
      from: null,
      memory: createGraphNetworkFocusMemory(IDENTITY.current),
      to: FOCUS.north,
    });

    expect(memory).toEqual(createGraphNetworkFocusMemory(IDENTITY.current));
  });

  it("forgets what was remembered for another book, reader or filter scope", () => {
    const memory = leave({
      from: null,
      memory: remembered({ scope: IDENTITY.otherFilters, selection: SELECTION.northLinks }),
      to: FOCUS.north,
    });

    expect(memory).toEqual(createGraphNetworkFocusMemory(IDENTITY.current));
  });
});

describe("settleGraphNetworkFocusRestore", () => {
  it("restores the selection the focus was left with", () => {
    const settled = settle({ memory: pending({ selection: SELECTION.northLinks }) });

    expect(settled.restored).toEqual({ selection: SELECTION.northLinks });
    expect(settled.memory.restore).toEqual({ kind: "applied" });
  });

  it("keeps a panel closed that was closed when the focus was left", () => {
    const isRestorable = vi.fn<(selection: GraphNetworkPanelEntry) => boolean>(() => false);

    const settled = settle({ isRestorable, memory: pending({ selection: null }) });

    expect(settled.restored).toEqual({ selection: null });
    expect(isRestorable).not.toHaveBeenCalled();
  });

  it("does not restore a selection that is no longer live on that level", () => {
    const settled = settle({
      isRestorable: () => false,
      memory: pending({ selection: SELECTION.geralt }),
    });

    expect(settled.restored).toBeNull();
    expect(settled.memory.restore).toEqual({ kind: "none" });
  });

  it("asks whether the remembered selection is still restorable", () => {
    const isRestorable = vi.fn<(selection: GraphNetworkPanelEntry) => boolean>(() => true);

    settle({ isRestorable, memory: pending({ selection: SELECTION.geralt }) });

    expect(isRestorable).toHaveBeenCalledExactlyOnceWith(SELECTION.geralt);
  });

  it("does not restore into another focus than the one entered", () => {
    const settled = settle({
      focusKey: FOCUS.south,
      memory: pending({ selection: SELECTION.northLinks }),
    });

    expect(settled.restored).toBeNull();
    expect(settled.memory.restore).toEqual({ kind: "none" });
  });

  it("changes nothing while no restore waits", () => {
    const memory = remembered({ selection: SELECTION.northLinks });

    const settled = settle({ memory });

    expect(settled).toEqual({ memory, restored: null });
    expect(settled.memory).toBe(memory);
  });

  it("restores nothing remembered for another book, reader or filter scope", () => {
    const settled = settle({
      memory: pending({ scope: IDENTITY.otherFilters, selection: SELECTION.northLinks }),
    });

    expect(settled).toEqual({
      memory: createGraphNetworkFocusMemory(IDENTITY.current),
      restored: null,
    });
  });
});

describe("reconcileGraphNetworkFocusLists", () => {
  it("starts the focused group from the list it was opened with", () => {
    const lists = reconcile({ group: GROUP.northMembers, seed: LIST.members });

    expect(lists.current).toEqual({ group: GROUP.northMembers, list: LIST.members });
  });

  it("keeps the same lists while the same group stays shown", () => {
    const lists = shown({ group: GROUP.northLinks, list: LIST.links });

    expect(reconcile({ group: GROUP.northLinks, lists, seed: LIST.members })).toBe(lists);
  });

  it("starts the list over when the focused group switches tab", () => {
    const lists = shown({ group: GROUP.northMembers, list: LIST.members });

    expect(reconcile({ group: GROUP.northLinks, lists }).current).toEqual({
      group: GROUP.northLinks,
      list: null,
    });
  });

  it("lets the list go once the focused group is no longer shown", () => {
    const lists = shown({ group: GROUP.northLinks, list: LIST.links });

    expect(reconcile({ group: null, lists }).current).toBeNull();
  });

  it("hands the list back when the focus is restored", () => {
    const left = leaveNorth(shown({ group: GROUP.northLinks, list: LIST.links }));

    const lists = reconcile({ group: GROUP.northLinks, isRestored: true, lists: left });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: LIST.links });
  });

  it("starts the list over when the focus is entered explicitly", () => {
    const left = leaveNorth(shown({ group: GROUP.northLinks, list: LIST.links }));

    const lists = reconcile({ group: GROUP.northLinks, lists: left });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: null });
  });

  it("starts the list over when the focus was left on another tab", () => {
    const left = leaveNorth(shown({ group: GROUP.northMembers, list: LIST.members }));

    const lists = reconcile({ group: GROUP.northLinks, isRestored: true, lists: left });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: null });
  });

  it("remembers no list for a focus left with its group not shown", () => {
    const shownLinks = shown({ group: GROUP.northLinks, list: LIST.links });
    const left = leaveNorth(reconcile({ group: null, lists: shownLinks }));

    const lists = reconcile({ group: GROUP.northLinks, isRestored: true, lists: left });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: null });
  });

  it("hands the list back once a restore that waited shows the group", () => {
    const left = leaveNorth(shown({ group: GROUP.northLinks, list: LIST.links }));
    const waiting = reconcile({ group: null, isRestored: true, lists: left });

    const lists = reconcile({ group: GROUP.northLinks, lists: waiting });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: LIST.links });
  });

  it("keeps the list of every focus that was left", () => {
    const leftNorth = leaveNorth(shown({ group: GROUP.northLinks, list: LIST.links }));
    const inSouth = reconcile({
      group: GROUP.southMembers,
      lists: leftNorth,
      scope: PANEL_SCOPE.south,
    });
    const leftSouth = reconcile({ group: null, lists: inSouth, scope: PANEL_SCOPE.overview });

    const lists = reconcile({ group: GROUP.northLinks, isRestored: true, lists: leftSouth });

    expect(lists.current).toEqual({ group: GROUP.northLinks, list: LIST.links });
  });
});

describe("recordGraphNetworkFocusList", () => {
  it("keeps the latest list of the shown group", () => {
    const lists = shown({ group: GROUP.northLinks, list: null });

    const next = recordGraphNetworkFocusList({ group: GROUP.northLinks, list: LIST.links, lists });

    expect(next.current).toEqual({ group: GROUP.northLinks, list: LIST.links });
  });

  it("ignores a list of a group that is no longer shown", () => {
    const lists = shown({ group: GROUP.northMembers, list: LIST.members });

    const next = recordGraphNetworkFocusList({ group: GROUP.northLinks, list: LIST.links, lists });

    expect(next).toBe(lists);
  });
});

function leave({
  from,
  memory = createGraphNetworkFocusMemory(IDENTITY.current),
  selection = null,
  to,
  via = "history",
}: {
  from: Nullable<string>;
  memory?: GraphNetworkFocusMemory;
  selection?: Nullable<GraphNetworkPanelEntry>;
  to: Nullable<string>;
  via?: "explicit" | "history";
}): GraphNetworkFocusMemory {
  return leaveGraphNetworkFocus({ from, memory, scope: IDENTITY.current, selection, to, via });
}

function leaveNorth(lists: GraphNetworkFocusLists): GraphNetworkFocusLists {
  return reconcile({ group: null, lists, scope: PANEL_SCOPE.overview });
}

function pending(input: NorthSnapshotInput): GraphNetworkFocusMemory {
  return { ...remembered(input), restore: { focusKey: FOCUS.north, kind: "pending" } };
}

function reconcile({
  group,
  isRestored = false,
  lists = createGraphNetworkFocusLists(PANEL_SCOPE.north),
  scope = PANEL_SCOPE.north,
  seed = null,
}: {
  group: Nullable<GraphNetworkGroupEntry>;
  isRestored?: boolean;
  lists?: GraphNetworkFocusLists;
  scope?: string;
  seed?: Nullable<GraphNetworkListSnapshot>;
}): GraphNetworkFocusLists {
  return reconcileGraphNetworkFocusLists({ group, isRestored, lists, scope, seed });
}

function remembered({
  scope = IDENTITY.current,
  selection,
}: NorthSnapshotInput): GraphNetworkFocusMemory {
  return { restore: { kind: "none" }, scope, snapshots: { [FOCUS.north]: { selection } } };
}

function settle({
  focusKey = FOCUS.north,
  isRestorable = () => true,
  memory,
}: {
  focusKey?: Nullable<string>;
  isRestorable?: (selection: GraphNetworkPanelEntry) => boolean;
  memory: GraphNetworkFocusMemory;
}): ReturnType<typeof settleGraphNetworkFocusRestore> {
  return settleGraphNetworkFocusRestore({
    focusKey,
    isRestorable,
    memory,
    scope: IDENTITY.current,
  });
}

function shown(current: GraphNetworkFocusList): GraphNetworkFocusLists {
  return { ...createGraphNetworkFocusLists(PANEL_SCOPE.north), current };
}
