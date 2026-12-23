import type { UpdateBookCharacter } from "@app/shared";

import { describe, expect, it } from "vitest";

import { buildBookCharacterUpdateData } from "./book-character-write.js";

const POV_OFF = {
  isPovCharacter: false,
  isUnreliableNarrator: false,
  isUnreliableNarratorSpoiler: false,
  narratorType: null,
};

function updateData({
  input,
  isPovCharacter,
  isUnreliableNarrator = false,
}: {
  input: UpdateBookCharacter;
  isPovCharacter: boolean;
  isUnreliableNarrator?: boolean;
}) {
  return buildBookCharacterUpdateData({ input, stored: { isPovCharacter, isUnreliableNarrator } });
}

describe("buildBookCharacterUpdateData narration", () => {
  it("leaves the stored narration alone when the edit does not touch it", () => {
    expect(
      updateData({
        input: { personalImpression: null },
        isPovCharacter: false,
        isUnreliableNarrator: true,
      }),
    ).toStrictEqual({ personalImpression: null });
  });

  it("writes a lone narrator type for a stored POV character", () => {
    expect(
      updateData({ input: { narratorType: "first_person" }, isPovCharacter: true }),
    ).toStrictEqual({ narratorType: "first_person" });
  });

  it("does not attach a narrator type to a character that is no longer a POV", () => {
    expect(
      updateData({ input: { narratorType: "first_person" }, isPovCharacter: false }),
    ).toStrictEqual(POV_OFF);
  });

  it("keeps the spoiler mark when the stored narrator is unreliable", () => {
    expect(
      updateData({
        input: { isUnreliableNarratorSpoiler: true },
        isPovCharacter: true,
        isUnreliableNarrator: true,
      }),
    ).toStrictEqual({ isUnreliableNarratorSpoiler: true });
  });

  it("drops the spoiler mark when the stored narrator is reliable", () => {
    expect(
      updateData({ input: { isUnreliableNarratorSpoiler: true }, isPovCharacter: true }),
    ).toStrictEqual({ isUnreliableNarratorSpoiler: false });
  });
});
