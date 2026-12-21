import { hashKey } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { speciesKeys } from "./species-keys";

const SPECIES = {
  first: "0b7e8f3a-5c2d-4e1f-9a6b-1c2d3e4f5a6b",
  second: "7d9c2e41-3b8a-4f6c-8e2d-5a1b9c0d7e3f",
} as const;

describe("speciesKeys.byIds", () => {
  it("gives the same key to the same species in any order", () => {
    expect(speciesKeys.byIds({ ids: [SPECIES.second, SPECIES.first] })).toEqual(
      speciesKeys.byIds({ ids: [SPECIES.first, SPECIES.second] }),
    );
  });

  it("keeps a missing set apart from an empty one", () => {
    expect(hashKey(speciesKeys.byIds({}))).not.toBe(hashKey(speciesKeys.byIds({ ids: [] })));
  });
});
