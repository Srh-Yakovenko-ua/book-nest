import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type {
  GraphNetworkListSnapshot,
  GraphNetworkPanelEntry,
  GraphNetworkPanelFrame,
  GraphNetworkPanelMemory,
} from "./graph-network-panel-memory";
import type { GraphReaderKey } from "./graph-workspace-request";

import {
  reconcileGraphNetworkPanelMemory,
  recordGraphNetworkPanelChild,
  toGraphNetworkPanelBackFrame,
  toGraphNetworkPanelScope,
} from "./graph-network-panel-memory";

type ScopeInput = Parameters<typeof toGraphNetworkPanelScope>[0];

const BOOK_ID = "book-witcher";

const READER: GraphReaderKey = { currentPage: 120, finishedAt: null, readingStatus: "reading" };

const SCOPE = scopeOf({});

const ENTRY = {
  geralt: { id: "geralt", kind: "character" },
  link: { id: "aggregate:cluster:group:north:cluster:group:south", kind: "aggregate" },
  northLinks: { id: "cluster:group:north", kind: "group", tab: "links" },
  northMembers: { id: "cluster:group:north", kind: "group", tab: "members" },
  pair: { id: "geralt:yennefer", kind: "connection" },
  south: { id: "cluster:group:south", kind: "group", tab: "members" },
  yennefer: { id: "yennefer", kind: "character" },
} satisfies Record<string, GraphNetworkPanelEntry>;

const LIST = {
  links: { expanded: false, limit: 20, query: "", rowKey: "cluster:group:south", scrollTop: 0 },
  members: { expanded: true, limit: 60, query: "ger", rowKey: "geralt", scrollTop: 480 },
  pairs: { expanded: false, limit: 40, query: "", rowKey: "geralt:ciri", scrollTop: 96 },
} satisfies Record<string, GraphNetworkListSnapshot>;

const FRAME = {
  linkToNorth: { child: ENTRY.northMembers, list: LIST.pairs, parent: ENTRY.link },
  northToGeralt: { child: ENTRY.geralt, list: LIST.members, parent: ENTRY.northMembers },
  northToLink: { child: ENTRY.link, list: LIST.links, parent: ENTRY.northLinks },
} satisfies Record<string, GraphNetworkPanelFrame>;

describe("reconcileGraphNetworkPanelMemory", () => {
  it("keeps the same memory while the recorded child is shown", () => {
    const memory = remember(FRAME.northToGeralt);

    expect(reconcile({ memory, target: ENTRY.geralt })).toBe(memory);
  });

  it("keeps the same memory while the recorded character opens one of its pairs", () => {
    const memory = remember(FRAME.northToGeralt);

    expect(reconcile({ delegatedChild: ENTRY.geralt, memory, target: ENTRY.pair })).toBe(memory);
  });

  it("drops the memory when the shared memory steps to a pair from another character", () => {
    const memory = remember(FRAME.northToGeralt);

    expect(reconcile({ delegatedChild: ENTRY.yennefer, memory, target: ENTRY.pair })).toBeNull();
  });

  it("pops the top frame and restores it when its parent is shown again", () => {
    const memory = remember(FRAME.northToLink);

    expect(reconcile({ memory, target: ENTRY.northLinks })).toEqual({
      frames: [],
      restored: FRAME.northToLink,
      scope: SCOPE,
    });
  });

  it("keeps the frames below the popped one", () => {
    const memory = remember(FRAME.linkToNorth, FRAME.northToGeralt);

    expect(reconcile({ memory, target: ENTRY.northMembers })).toEqual({
      frames: [FRAME.linkToNorth],
      restored: FRAME.northToGeralt,
      scope: SCOPE,
    });
  });

  it.each<{ label: string; memory: GraphNetworkPanelMemory; target: GraphNetworkPanelEntry }>([
    {
      label: "with no frame left",
      memory: { frames: [], restored: FRAME.northToLink, scope: SCOPE },
      target: ENTRY.northLinks,
    },
    {
      label: "with a frame below",
      memory: { frames: [FRAME.linkToNorth], restored: FRAME.northToGeralt, scope: SCOPE },
      target: ENTRY.northMembers,
    },
  ])("keeps the memory while the restored parent stays shown $label", ({ memory, target }) => {
    expect(reconcile({ memory, target })).toBe(memory);
  });

  it("clears the restored frame when the restored group switches tab", () => {
    const memory = { frames: [], restored: FRAME.northToLink, scope: SCOPE };

    const next = reconcile({ memory, target: ENTRY.northMembers });

    expect(next?.restored ?? null).toBeNull();
  });

  it.each<{ change: Partial<ScopeInput>; label: string }>([
    { change: { bookId: "book-blood-of-elves" }, label: "another book" },
    { change: { reader: { ...READER, currentPage: 240 } }, label: "another reading position" },
    { change: { focusBucketId: "cluster:group:north" }, label: "a focused group" },
  ])("drops the memory for $label", ({ change }) => {
    const memory = remember(FRAME.northToGeralt);

    expect(reconcile({ memory, scope: scopeOf(change), target: ENTRY.geralt })).toBeNull();
  });

  it("drops the memory when the panel closes", () => {
    const memory = remember(FRAME.northToGeralt);

    expect(reconcile({ memory, target: null })).toBeNull();
  });

  it.each<{ label: string; memory: GraphNetworkPanelMemory; target: GraphNetworkPanelEntry }>([
    { label: "another group", memory: remember(FRAME.northToGeralt), target: ENTRY.south },
    { label: "another character", memory: remember(FRAME.northToGeralt), target: ENTRY.yennefer },
    {
      label: "a pair the shared memory did not open",
      memory: remember(FRAME.northToGeralt),
      target: ENTRY.pair,
    },
    {
      label: "another group after a restore",
      memory: { frames: [], restored: FRAME.northToLink, scope: SCOPE },
      target: ENTRY.south,
    },
  ])("drops the memory when $label is shown", ({ memory, target }) => {
    expect(reconcile({ memory, target })).toBeNull();
  });
});

describe("recordGraphNetworkPanelChild", () => {
  it("stacks a child on the restored parent and forgets the restored frame", () => {
    const memory = recordGraphNetworkPanelChild({
      child: ENTRY.yennefer,
      list: LIST.members,
      memory: { frames: [FRAME.linkToNorth], restored: FRAME.northToGeralt, scope: SCOPE },
      parent: ENTRY.northMembers,
      scope: SCOPE,
    });

    expect(memory).toEqual({
      frames: [
        FRAME.linkToNorth,
        { child: ENTRY.yennefer, list: LIST.members, parent: ENTRY.northMembers },
      ],
      restored: null,
      scope: SCOPE,
    });
  });

  it("starts a new stack under another scope", () => {
    const focused = scopeOf({ focusBucketId: "cluster:group:north" });

    const memory = recordGraphNetworkPanelChild({
      child: ENTRY.geralt,
      list: LIST.members,
      memory: remember(FRAME.linkToNorth),
      parent: ENTRY.northMembers,
      scope: focused,
    });

    expect(memory).toEqual({ frames: [FRAME.northToGeralt], restored: null, scope: focused });
  });
});

describe("toGraphNetworkPanelBackFrame", () => {
  it("offers the top frame as the way back from its child", () => {
    const back = toGraphNetworkPanelBackFrame({
      memory: remember(FRAME.northToGeralt),
      target: ENTRY.geralt,
    });

    expect(back).toEqual(FRAME.northToGeralt);
  });

  it.each<{
    label: string;
    memory: Nullable<GraphNetworkPanelMemory>;
    target: Nullable<GraphNetworkPanelEntry>;
  }>([
    { label: "the parent", memory: remember(FRAME.northToGeralt), target: ENTRY.northMembers },
    { label: "another group", memory: remember(FRAME.northToGeralt), target: ENTRY.south },
    { label: "a closed panel", memory: remember(FRAME.northToGeralt), target: null },
    { label: "an empty memory", memory: null, target: ENTRY.geralt },
  ])("offers no way back from $label", ({ memory, target }) => {
    expect(toGraphNetworkPanelBackFrame({ memory, target })).toBeNull();
  });
});

describe("toGraphNetworkPanelScope", () => {
  it("builds the same scope from an equal reader", () => {
    expect(scopeOf({ reader: { ...READER } })).toBe(SCOPE);
  });
});

function reconcile({
  delegatedChild = null,
  memory,
  scope = SCOPE,
  target,
}: {
  delegatedChild?: Nullable<GraphNetworkPanelEntry>;
  memory: GraphNetworkPanelMemory;
  scope?: string;
  target: Nullable<GraphNetworkPanelEntry>;
}): Nullable<GraphNetworkPanelMemory> {
  return reconcileGraphNetworkPanelMemory({ delegatedChild, memory, scope, target });
}

function remember(...frames: readonly GraphNetworkPanelFrame[]): GraphNetworkPanelMemory {
  return frames.reduce<GraphNetworkPanelMemory>(
    (memory, { child, list, parent }) =>
      recordGraphNetworkPanelChild({ child, list, memory, parent, scope: SCOPE }),
    { frames: [], restored: null, scope: SCOPE },
  );
}

function scopeOf(change: Partial<ScopeInput>): string {
  return toGraphNetworkPanelScope({
    bookId: BOOK_ID,
    focusBucketId: null,
    reader: READER,
    ...change,
  });
}
