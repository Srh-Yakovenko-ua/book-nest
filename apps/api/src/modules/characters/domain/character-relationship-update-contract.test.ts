import { UpdateCharacterRelationshipSchema } from "@app/shared";
import { describe, expect, it } from "vitest";

const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("UpdateCharacterRelationshipSchema sourceCharacterId", () => {
  it("accepts a source on its own as a change", () => {
    const result = UpdateCharacterRelationshipSchema.safeParse({ sourceCharacterId: ALICE });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ confirmWarnings: false, sourceCharacterId: ALICE });
  });

  it("keeps the source optional for the fields that existed before", () => {
    const result = UpdateCharacterRelationshipSchema.safeParse({ isCanonical: true });

    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("sourceCharacterId");
  });

  it.each([
    { body: { sourceCharacterId: "alice" }, label: "a source that is not a uuid" },
    { body: { sourceCharacterId: null }, label: "a null source" },
    { body: { targetCharacterId: ALICE }, label: "a target" },
    { body: { confirmWarnings: true }, label: "a body that changes nothing" },
  ])("rejects $label", ({ body }) => {
    expect(UpdateCharacterRelationshipSchema.safeParse(body).success).toBe(false);
  });
});
