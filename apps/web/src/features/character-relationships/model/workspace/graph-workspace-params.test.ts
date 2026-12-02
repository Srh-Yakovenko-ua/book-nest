import type { RelationshipType } from "@app/shared";

import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";

import type { GraphWorkspaceParams } from "./graph-workspace-params";

import {
  canonicalizeGraphWorkspaceParams,
  countGraphWorkspaceFilters,
  GRAPH_WORKSPACE_RESET,
  graphWorkspaceParsers,
  isGraphWorkspaceMapChanged,
  needsGraphWorkspaceCanonicalReplace,
  normalizeGraphWorkspaceFilters,
  toAllowedGraphWorkspaceTypes,
  toTreeLinks,
  toTreeOptions,
} from "./graph-workspace-params";

const CHARACTER = {
  ciri: "c1c1c1c1-0000-4000-8000-000000000001",
  geralt: "9e9e9e9e-0000-4000-8000-000000000002",
} as const;

const loadGraphWorkspaceParams = createLoader(graphWorkspaceParsers);

const DEFAULT_PARAMS = loadGraphWorkspaceParams(new URLSearchParams());

describe("normalizeGraphWorkspaceFilters", () => {
  it("dedupes the categories and orders them by the shared category order", () => {
    const filters = normalizeGraphWorkspaceFilters({
      categories: ["social", "family", "social"],
      types: [],
    });

    expect(filters.categories).toEqual(["family", "social"]);
  });

  it("keeps every type, deduped and in the shared type order, when no category is selected", () => {
    const filters = normalizeGraphWorkspaceFilters({
      categories: [],
      types: ["enemy_of", "friend_of", "spouse_of", "friend_of"],
    });

    expect(filters.types).toEqual(["spouse_of", "friend_of", "enemy_of"]);
  });

  it("drops the types that belong to none of the selected categories", () => {
    const filters = normalizeGraphWorkspaceFilters({
      categories: ["social"],
      types: ["enemy_of", "friend_of", "spouse_of"],
    });

    expect(filters).toEqual({ categories: ["social"], types: ["friend_of"] });
  });
});

describe("toAllowedGraphWorkspaceTypes", () => {
  it("allows every type when no category is selected", () => {
    expect(toAllowedGraphWorkspaceTypes([])).toBeNull();
  });

  it("allows only the types of the selected categories", () => {
    const allowed = toAllowedGraphWorkspaceTypes(["family", "social"]);
    const candidates: RelationshipType[] = ["enemy_of", "friend_of", "mentor_of", "spouse_of"];

    expect(candidates.filter((type) => allowed?.has(type))).toEqual(["friend_of", "spouse_of"]);
  });
});

describe("canonicalizeGraphWorkspaceParams", () => {
  it("drops the path endpoints while the path is closed", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      from: CHARACTER.geralt,
      to: CHARACTER.ciri,
    });

    expect(canonical).toMatchObject({ from: null, path: false, to: null });
  });

  it("keeps the path endpoints while the path is open", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      from: CHARACTER.geralt,
      path: true,
      to: CHARACTER.ciri,
    });

    expect(canonical).toMatchObject({ from: CHARACTER.geralt, path: true, to: CHARACTER.ciri });
  });

  it("normalizes the filters it carries", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      categories: ["social", "family"],
      types: ["enemy_of", "friend_of"],
    });

    expect(canonical).toMatchObject({ categories: ["family", "social"], types: ["friend_of"] });
  });

  it("keeps the focused network group in the network view", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      networkFocus: "north",
      view: "network",
    });

    expect(canonical.networkFocus).toBe("north");
  });

  it.each(["person", "tree"] as const)("drops the focused network group in the %s view", (view) => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      networkFocus: "north",
      view,
    });

    expect(canonical.networkFocus).toBeNull();
  });

  it("keeps the focused network group while the path is open in the network view", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      networkFocus: "north",
      path: true,
      view: "network",
    });

    expect(canonical.networkFocus).toBe("north");
  });

  it.each(["person", "tree"] as const)(
    "drops the focused network group while the path is open in the %s view",
    (view) => {
      const canonical = canonicalizeGraphWorkspaceParams({
        ...DEFAULT_PARAMS,
        networkFocus: "north",
        path: true,
        view,
      });

      expect(canonical.networkFocus).toBeNull();
    },
  );

  it("keeps the person list mode in the person view", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      personMode: "list",
      view: "person",
    });

    expect(canonical.personMode).toBe("list");
  });

  it.each(["tree", "network"] as const)(
    "resets the person list mode to the map in the %s view",
    (view) => {
      const canonical = canonicalizeGraphWorkspaceParams({
        ...DEFAULT_PARAMS,
        personMode: "list",
        view,
      });

      expect(canonical.personMode).toBe("map");
    },
  );

  it("leaves the other params alone while it resets the person mode", () => {
    const params: GraphWorkspaceParams = {
      ...DEFAULT_PARAMS,
      characterId: CHARACTER.geralt,
      depth: 3,
      networkGroup: "importance",
      personMode: "list",
      treeDown: 1,
      treeScope: "full",
      treeUp: 3,
      view: "tree",
    };

    expect(canonicalizeGraphWorkspaceParams(params)).toEqual({ ...params, personMode: "map" });
  });

  it("keeps all person lines in the person view", () => {
    const canonical = canonicalizeGraphWorkspaceParams({
      ...DEFAULT_PARAMS,
      lines: "all",
      view: "person",
    });

    expect(canonical.lines).toBe("all");
  });

  it.each(["tree", "network"] as const)(
    "resets all person lines to the main lines in the %s view",
    (view) => {
      const canonical = canonicalizeGraphWorkspaceParams({ ...DEFAULT_PARAMS, lines: "all", view });

      expect(canonical.lines).toBe("primary");
    },
  );
});

describe("lines", () => {
  it("shows the main lines when the URL names no lines", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams()).lines).toBe("primary");
  });

  it("shows all lines for lines=all", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams("lines=all")).lines).toBe("all");
  });

  it("falls back to the main lines for an unknown value", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams("lines=some")).lines).toBe("primary");
  });
});

describe("personMode", () => {
  it("shows the person map when the URL names no mode", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams()).personMode).toBe("map");
  });

  it("shows the person list for personMode=list", () => {
    const params = loadGraphWorkspaceParams(new URLSearchParams("personMode=list"));

    expect(params.personMode).toBe("list");
  });

  it("falls back to the person map for an unknown mode", () => {
    const params = loadGraphWorkspaceParams(new URLSearchParams("personMode=grid"));

    expect(params.personMode).toBe("map");
  });
});

describe("networkFocus", () => {
  it("reads no focused group when the URL names none", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams("view=network")).networkFocus).toBeNull();
  });

  it("reads the focused group key in lower case", () => {
    const params = loadGraphWorkspaceParams(
      new URLSearchParams("networkFocus=F1F1F1F1-0000-4000-8000-00000000000A_x&view=network"),
    );

    expect(params.networkFocus).toBe("f1f1f1f1-0000-4000-8000-00000000000a_x");
  });

  it("reads a key of 64 characters", () => {
    const key = "a".repeat(64);
    const params = loadGraphWorkspaceParams(new URLSearchParams({ networkFocus: key }));

    expect(params.networkFocus).toBe(key);
  });

  it.each(["", "a.b", "a/b", "has space", "a:b", "a".repeat(65)])(
    "reads no focused group for the key '%s'",
    (key) => {
      const params = loadGraphWorkspaceParams(new URLSearchParams({ networkFocus: key }));

      expect(params.networkFocus).toBeNull();
    },
  );
});

describe("needsGraphWorkspaceCanonicalReplace", () => {
  it.each([
    "depth=7",
    "view=bogus",
    "characterId=not-a-uuid",
    "view=person",
    "depth=1",
    "categories=social,family",
    `from=${CHARACTER.geralt}`,
    "treeLinks=siblings,marriages",
    "treeLinks=marriages,siblings,guardians,distant",
    "treeLinks=foo",
    "treeScope=branch&view=tree",
    "treeScope=bogus&view=tree",
    "networkFocus=north",
    "networkFocus=North&view=network",
    "networkFocus=a.b&view=network",
    "networkFocus=north&path=1&view=tree",
    "personMode=map",
    "personMode=list&view=tree",
    "personMode=list&view=network",
    "lines=primary",
    "lines=some",
    "lines=all&view=tree",
    "lines=all&view=network",
  ])("asks for a replace when the URL reads '%s'", (query) => {
    expect(needsReplaceFor(query)).toBe(true);
  });

  it.each([
    "",
    `characterId=${CHARACTER.geralt}&depth=3`,
    "categories=family,social&types=spouse_of,friend_of&view=network",
    `from=${CHARACTER.geralt}&path=1&to=${CHARACTER.ciri}&view=tree`,
    "treeLinks=marriages,siblings&view=tree",
    "treeLinks=none&view=tree",
    "treeScope=full&view=tree",
    "networkFocus=north&view=network",
    "networkFocus=north&path=1&view=network",
    "personMode=list",
    "lines=all",
  ])("leaves the canonical URL '%s' alone", (query) => {
    expect(needsReplaceFor(query)).toBe(false);
  });
});

describe("treeLinks", () => {
  it("shows marriages, siblings, guardians and distant relatives when the URL names none", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams()).treeLinks).toEqual([
      "marriages",
      "siblings",
      "guardians",
      "distant",
    ]);
  });

  it("shows no tree links for treeLinks=none", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams("treeLinks=none")).treeLinks).toEqual([]);
  });

  it("reads the tree links in the canonical order", () => {
    const params = loadGraphWorkspaceParams(new URLSearchParams("treeLinks=siblings,marriages"));

    expect(params.treeLinks).toEqual(["marriages", "siblings"]);
  });

  it.each(["treeLinks=foo", "treeLinks=marriages,foo"])(
    "falls back to the default tree links for '%s'",
    (query) => {
      expect(loadGraphWorkspaceParams(new URLSearchParams(query)).treeLinks).toEqual([
        "marriages",
        "siblings",
        "guardians",
        "distant",
      ]);
    },
  );

  it("leaves the relationship filters untouched", () => {
    const canonical = canonicalizeGraphWorkspaceParams(
      loadGraphWorkspaceParams(new URLSearchParams("categories=family&treeLinks=siblings")),
    );

    expect(canonical).toMatchObject({ categories: ["family"], treeLinks: ["siblings"], types: [] });
  });
});

describe("treeScope", () => {
  it("shows a branch of the tree when the URL names no scope", () => {
    expect(loadGraphWorkspaceParams(new URLSearchParams("view=tree")).treeScope).toBe("branch");
  });

  it("shows the whole genealogy for treeScope=full", () => {
    const params = loadGraphWorkspaceParams(new URLSearchParams("treeScope=full&view=tree"));

    expect(params.treeScope).toBe("full");
  });

  it.each(["treeScope=bogus", "treeScope=whole"])(
    "falls back to a branch of the tree for '%s'",
    (query) => {
      expect(loadGraphWorkspaceParams(new URLSearchParams(query)).treeScope).toBe("branch");
    },
  );
});

describe("toTreeOptions", () => {
  it("switches on exactly the listed tree links", () => {
    expect(toTreeOptions(["siblings", "exUnions"])).toEqual({
      distant: false,
      exUnions: true,
      guardians: false,
      marriages: false,
      siblings: true,
    });
  });
});

describe("toTreeLinks", () => {
  it("lists the switched-on tree links in the canonical order", () => {
    expect(
      toTreeLinks({
        distant: true,
        exUnions: false,
        guardians: false,
        marriages: true,
        siblings: true,
      }),
    ).toEqual(["marriages", "siblings", "distant"]);
  });
});

describe("isGraphWorkspaceMapChanged", () => {
  it("resets the map to no centre, no filters, one step and the main lines", () => {
    expect(GRAPH_WORKSPACE_RESET.map).toEqual({
      categories: [],
      characterId: null,
      depth: 1,
      lines: "primary",
      types: [],
    });
  });

  it("resets the filters to no categories and no types", () => {
    expect(GRAPH_WORKSPACE_RESET.filters).toEqual({ categories: [], types: [] });
  });

  it("resets the whole network to groups with no filters, path or focused group", () => {
    expect(GRAPH_WORKSPACE_RESET.network).toEqual({
      categories: [],
      from: null,
      networkFocus: null,
      networkGroup: "group",
      path: false,
      to: null,
      types: [],
    });
  });

  it("sees no change on the default map", () => {
    expect(isGraphWorkspaceMapChanged(DEFAULT_PARAMS)).toBe(false);
  });

  it.each<{ change: Partial<GraphWorkspaceParams>; label: string }>([
    { change: { characterId: CHARACTER.geralt }, label: "a centre character" },
    { change: { categories: ["family"] }, label: "a selected category" },
    { change: { types: ["biological_child_of"] }, label: "a selected type" },
    { change: { depth: 2 }, label: "two steps" },
    { change: { lines: "all" }, label: "all person lines" },
  ])("sees a change with $label", ({ change }) => {
    expect(isGraphWorkspaceMapChanged({ ...DEFAULT_PARAMS, ...change })).toBe(true);
  });

  it("sees no change once the reset is applied to a changed map", () => {
    const changed: GraphWorkspaceParams = {
      ...DEFAULT_PARAMS,
      categories: ["family"],
      characterId: CHARACTER.geralt,
      depth: 3,
      lines: "all",
      types: ["spouse_of"],
    };

    expect(isGraphWorkspaceMapChanged({ ...changed, ...GRAPH_WORKSPACE_RESET.map })).toBe(false);
  });
});

describe("countGraphWorkspaceFilters", () => {
  it("counts the selected categories and types but not the person lines", () => {
    const params: GraphWorkspaceParams = {
      ...DEFAULT_PARAMS,
      categories: ["family"],
      lines: "all",
      types: ["spouse_of"],
    };

    expect(countGraphWorkspaceFilters(params)).toBe(2);
  });

  it("counts no filter for all person lines alone", () => {
    const params: GraphWorkspaceParams = { ...DEFAULT_PARAMS, lines: "all" };

    expect(countGraphWorkspaceFilters(params)).toBe(0);
  });
});

function needsReplaceFor(query: string): boolean {
  const search = new URLSearchParams(query);
  return needsGraphWorkspaceCanonicalReplace({
    canonical: canonicalizeGraphWorkspaceParams(loadGraphWorkspaceParams(search)),
    search,
  });
}
