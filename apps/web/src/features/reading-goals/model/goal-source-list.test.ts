import { describe, expect, it } from "vitest";

import { GOAL_SOURCE_TRASH_HREF, goalSourceList } from "./goal-source-list";

const LIST = { id: "11111111-1111-4111-8111-111111111111", name: "Фентезі" };

describe("goalSourceList", () => {
  it("links an active source list by its id and name", () => {
    expect(goalSourceList({ list: LIST, sourceListState: "active" })).toEqual({
      id: LIST.id,
      kind: "active",
      name: LIST.name,
    });
  });

  it("marks a trashed source list and keeps its name", () => {
    expect(goalSourceList({ list: LIST, sourceListState: "trashed" })).toEqual({
      kind: "trashed",
      name: LIST.name,
    });
  });

  it("marks a trashed source list even when its name is gone", () => {
    expect(goalSourceList({ list: null, sourceListState: "trashed" })).toEqual({
      kind: "trashed",
      name: undefined,
    });
  });

  it("reports a missing source list without a name or link", () => {
    expect(goalSourceList({ list: LIST, sourceListState: "missing" })).toEqual({
      kind: "missing",
    });
  });

  it.each(["unavailable", undefined] as const)(
    "names the list without a link when its state is %s",
    (sourceListState) => {
      expect(goalSourceList({ list: LIST, sourceListState })).toEqual({
        kind: "named",
        name: LIST.name,
      });
    },
  );

  it.each(["active", "unavailable", undefined] as const)(
    "shows no source when a goal in state %s has no list",
    (sourceListState) => {
      expect(goalSourceList({ list: null, sourceListState })).toEqual({ kind: "none" });
    },
  );

  it("sends trashed sources to the book list filter of the trash", () => {
    expect(GOAL_SOURCE_TRASH_HREF).toBe("/trash?type=book_list");
  });
});
