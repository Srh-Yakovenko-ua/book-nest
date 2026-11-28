import { describe, expect, it } from "vitest";

import type { CharacterQualifiedName } from "./character-display-name";

import { splitCharacterQualifier } from "./character-display-name";

describe("splitCharacterQualifier", () => {
  it.each<{ expected: CharacterQualifiedName; input: string }>([
    {
      expected: { name: "Aegon I Targaryen", qualifier: "the Conqueror" },
      input: "Aegon I Targaryen (the Conqueror)",
    },
    {
      expected: { name: "Aegon Targaryen", qualifier: "son of Rhaegar" },
      input: "Aegon Targaryen (son of Rhaegar)",
    },
  ])("splits the trailing qualifier off $input", ({ expected, input }) => {
    expect(splitCharacterQualifier(input)).toEqual(expected);
  });

  it.each(["Daenerys Targaryen", "Aegon (the Younger) Targaryen"])(
    "keeps %s whole when it does not end in a qualifier",
    (input) => {
      expect(splitCharacterQualifier(input)).toEqual({ name: input, qualifier: null });
    },
  );

  it("keeps a lone parenthesis as the name rather than an empty name", () => {
    expect(splitCharacterQualifier("(x)")).toEqual({ name: "(x)", qualifier: null });
  });

  it("reports no qualifier for empty trailing parentheses", () => {
    expect(splitCharacterQualifier("Name ()").qualifier).toBeNull();
  });
});
