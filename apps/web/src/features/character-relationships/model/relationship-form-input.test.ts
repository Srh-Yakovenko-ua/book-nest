import type {
  CharacterRelationshipDetailsView,
  CreateCharacterRelationship,
  Nullable,
  RelationshipType,
  UpdateCharacterRelationship,
  UpsertRelationshipBookState,
} from "@app/shared";

import { describe, expect, it } from "vitest";

import type {
  RelationshipBookStateFormInput,
  RelationshipFormValues,
  RelationshipParticipant,
} from "./relationship-form-schema";

import {
  toCreateRelationshipRequest,
  toRelationshipCreateSemantics,
} from "./relationship-create-semantics";
import {
  relationshipBookStateDefaults,
  relationshipCreateDefaults,
  relationshipEditDefaults,
  toRelationshipBookStateInput,
  toUpdateRelationshipInput,
} from "./relationship-form-input";
import { makeEditableRelationship, RELATIONSHIP_FIXTURE } from "./relationships.fixtures";

type KeptTypeCase = {
  name: string;
  relationship: CharacterRelationshipDetailsView;
  type: RelationshipType;
};

const GERALT: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.geralt };
const CIRI: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.ciri };

const CATALOG_DIRECTIONS = [
  { category: "family", held: "symmetric", sent: "directed", type: "guardian_of" },
  { category: "family", held: "directed", sent: "symmetric", type: "sibling_of" },
  { category: "mentorship", held: "symmetric", sent: "directed", type: "mentor_of" },
  { category: "romantic", held: "directed", sent: "symmetric", type: "engaged_to" },
] as const;

const AUDIO_POSITIONS = [
  { seconds: 3930, text: "1:05:30" },
  { seconds: 330, text: "05:30" },
  { seconds: 1, text: "0:00:01" },
  { seconds: 43200, text: "12:00:00" },
] as const;

const CUSTOM_RELATIONSHIP = makeEditableRelationship({
  category: "custom",
  customType: "побратими",
  directionality: "symmetric",
  type: "custom",
});

function bookStateInput(
  overrides: Partial<RelationshipBookStateFormInput>,
): UpsertRelationshipBookState {
  return toRelationshipBookStateInput({ ...relationshipBookStateDefaults(null), ...overrides });
}

function createInput(overrides: Partial<RelationshipFormValues>): CreateCharacterRelationship {
  const values: RelationshipFormValues = {
    ...relationshipCreateDefaults({ bookId: RELATIONSHIP_FIXTURE.book.id, focusCharacter: GERALT }),
    target: CIRI,
    type: "guardian_of",
    ...overrides,
  };
  const semantics = toRelationshipCreateSemantics({ draft: values, orientation: "forward" });
  if (semantics === null) throw new Error("The create draft is incomplete");
  return toCreateRelationshipRequest({
    bookState: values.bookState,
    confirmWarnings: false,
    semantics,
  });
}

function updateInput({
  relationship,
  sourceCharacterId = relationship.sourceCharacterId,
  values,
}: {
  relationship: CharacterRelationshipDetailsView;
  sourceCharacterId?: string;
  values: Partial<RelationshipFormValues> & Pick<RelationshipFormValues, "type">;
}): Nullable<UpdateCharacterRelationship> {
  return toUpdateRelationshipInput({
    confirmWarnings: false,
    relationship,
    roles: { firstLabelCharacterId: relationship.sourceCharacterId, sourceCharacterId },
    values: {
      ...relationshipEditDefaults({ bookId: RELATIONSHIP_FIXTURE.book.id, relationship }),
      ...values,
    },
  });
}

describe("toCreateRelationshipInput direction", () => {
  it.each(CATALOG_DIRECTIONS)(
    "sends the catalog direction $sent for $type even when the form held $held",
    ({ category, held, sent, type }) => {
      expect(createInput({ category, directionality: held, type }).directionality).toBe(sent);
    },
  );

  it.each(["directed", "symmetric"] as const)(
    "sends the direction %s the author chose for a custom type",
    (directionality) => {
      expect(
        createInput({ category: "custom", customType: "побратими", directionality, type: "custom" })
          .directionality,
      ).toBe(directionality);
    },
  );

  it("sends the custom type name only for a custom type", () => {
    expect(createInput({ customType: "побратими", type: "guardian_of" }).customType).toBeNull();
  });
});

describe("toRelationshipBookStateInput audio positions", () => {
  it.each(AUDIO_POSITIONS)("stores $text as $seconds seconds", ({ seconds, text }) => {
    expect(bookStateInput({ introducedAudio: text }).introducedAudioSeconds).toBe(seconds);
  });

  it("stores the end position separately from the start", () => {
    expect(bookStateInput({ endedAudio: "05:30", introducedAudio: "1:05:30" })).toMatchObject({
      endedAudioSeconds: 330,
      introducedAudioSeconds: 3930,
    });
  });

  it("stores an empty audio position as no position", () => {
    expect(bookStateInput({ introducedAudio: "" }).introducedAudioSeconds).toBeNull();
  });
});

describe("toUpdateRelationshipInput roles", () => {
  const relationship = makeEditableRelationship({
    category: "romantic",
    sourceLabel: "закоханий",
    targetLabel: "кохана",
    type: "unrequited_love_for",
  });

  it("sends only the new source when the role is turned over", () => {
    expect(
      updateInput({
        relationship,
        sourceCharacterId: CIRI.id,
        values: { type: "unrequited_love_for" },
      }),
    ).toEqual({ confirmWarnings: false, sourceCharacterId: CIRI.id });
  });

  it("binds a changed label to its character through the source it is sent with", () => {
    const values = { sourceLabel: "друг", type: "unrequited_love_for" } as const;

    expect(updateInput({ relationship, values })).toEqual({
      confirmWarnings: false,
      sourceCharacterId: GERALT.id,
      sourceLabel: "друг",
    });
    expect(updateInput({ relationship, sourceCharacterId: CIRI.id, values })).toEqual({
      confirmWarnings: false,
      sourceCharacterId: CIRI.id,
      targetLabel: "друг",
    });
  });
});

describe("toUpdateRelationshipInput type changes", () => {
  it.each<KeptTypeCase>([
    {
      name: "a stored inverse member",
      relationship: makeEditableRelationship({ type: "ward_of" }),
      type: "ward_of",
    },
    { name: "a stored custom type", relationship: CUSTOM_RELATIONSHIP, type: "custom" },
  ])("R03 sends no type for $name the author kept", ({ relationship, type }) => {
    expect(updateInput({ relationship, values: { isCanonical: true, type } })).toEqual({
      confirmWarnings: false,
      isCanonical: true,
    });
  });

  it("R10 sends nothing when the author kept the stored inverse member untouched", () => {
    const relationship = makeEditableRelationship({ type: "ward_of" });

    expect(updateInput({ relationship, values: { type: "ward_of" } })).toBeNull();
  });

  it("R03 sends the inverse member when the author picks the reverse role", () => {
    expect(
      updateInput({ relationship: makeEditableRelationship(), values: { type: "ward_of" } }),
    ).toEqual({ category: "family", confirmWarnings: false, customType: null, type: "ward_of" });
  });

  it("R03 sends the custom name when a catalog type becomes custom", () => {
    expect(
      updateInput({
        relationship: makeEditableRelationship(),
        values: { category: "custom", customType: "побратими", type: "custom" },
      }),
    ).toEqual({
      category: "custom",
      confirmWarnings: false,
      customType: "побратими",
      type: "custom",
    });
  });

  it("R03 sends no custom name when a custom type moves to the catalog", () => {
    expect(
      updateInput({
        relationship: CUSTOM_RELATIONSHIP,
        values: { category: "mentorship", type: "mentor_of" },
      }),
    ).toEqual({
      category: "mentorship",
      confirmWarnings: false,
      customType: null,
      type: "mentor_of",
    });
  });
});
