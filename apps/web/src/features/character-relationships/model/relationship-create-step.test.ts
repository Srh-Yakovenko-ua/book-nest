import { describe, expect, it } from "vitest";

import type {
  RelationshipCreateBookContextKind,
  RelationshipCreateErrorReveal,
} from "./relationship-create-step";
import type { RelationshipFormField } from "./relationship-form-schema";
import type { RelationshipFieldErrorReason } from "./relationship-save-error";

import {
  heldCounterparts,
  isCreatePairError,
  planCreateErrorReveal,
  restoreCounterparts,
} from "./relationship-create-step";

type ErrorRevealCase = {
  fields: readonly RelationshipFormField[];
  name: string;
  reveal: RelationshipCreateErrorReveal;
};

type FieldErrorCase = {
  field: RelationshipFormField;
  reason: RelationshipFieldErrorReason;
};

const CIRI = { avatarUrl: null, id: "ciri", name: "Цірі" };
const GERALT = { avatarUrl: null, id: "geralt", name: "Ґеральт" };

describe("counterparts across a book change", () => {
  it("holds the counterpart but not the focus character", () => {
    expect(
      heldCounterparts({
        focusId: GERALT.id,
        held: { source: null, target: null },
        pair: { source: GERALT, target: CIRI },
      }),
    ).toEqual({ source: null, target: CIRI.id });
  });

  it("keeps the ids of an unfinished check when the book changes again", () => {
    expect(
      heldCounterparts({
        focusId: null,
        held: { source: GERALT.id, target: CIRI.id },
        pair: { source: null, target: null },
      }),
    ).toEqual({ source: GERALT.id, target: CIRI.id });
  });

  it("restores only the counterpart that the new roster has", () => {
    expect(
      restoreCounterparts({
        held: { source: GERALT.id, target: CIRI.id },
        pair: { source: null, target: null },
        roster: [CIRI],
      }),
    ).toEqual({ droppedCount: 1, keptCount: 1, pair: { source: null, target: CIRI } });
  });

  it("leaves out a held character that was meanwhile picked for the other side", () => {
    expect(
      restoreCounterparts({
        held: { source: GERALT.id, target: null },
        pair: { source: null, target: GERALT },
        roster: [GERALT],
      }).pair,
    ).toEqual({ source: null, target: GERALT });
  });
});

describe("isCreatePairError", () => {
  it.each<FieldErrorCase>([
    { field: "bookId", reason: "bookContextInvalid" },
    { field: "target", reason: "characterNotFound" },
    { field: "target", reason: "selfReference" },
  ])(
    "routes $reason to the pair even when the author can pick another book",
    ({ field, reason }) => {
      expect(isCreatePairError({ bookContextKind: "choice", field, reason })).toBe(true);
    },
  );

  it.each<FieldErrorCase>([
    { field: "bookId", reason: "bookNotFound" },
    { field: "type", reason: "directionMismatch" },
    { field: "type", reason: "duplicate" },
  ])("keeps $reason on its field when the author can pick another book", ({ field, reason }) => {
    expect(isCreatePairError({ bookContextKind: "choice", field, reason })).toBe(false);
  });
});

describe("planCreateErrorReveal", () => {
  it.each<ErrorRevealCase>([
    {
      fields: ["bookState.introducedPage"],
      name: "opens the positions without the endings for a start page error",
      reveal: {
        focus: { field: "bookState.introducedPage", kind: "field" },
        sections: ["positions"],
      },
    },
    {
      fields: ["bookState.endedAudio"],
      name: "opens the positions and endings for an end audio error",
      reveal: {
        focus: { field: "bookState.endedAudio", kind: "field" },
        sections: ["positions", "endings"],
      },
    },
    {
      fields: ["bookState.isTypeSpoiler"],
      name: "opens the spoilers for a type spoiler error",
      reveal: {
        focus: { field: "bookState.isTypeSpoiler", kind: "field" },
        sections: ["spoilers"],
      },
    },
    {
      fields: ["bookState.status"],
      name: "opens the state and focuses the status for a status error",
      reveal: { focus: { kind: "status" }, sections: ["state"] },
    },
    {
      fields: ["bookState.endedAudio", "bookState.hideRelationshipAsSpoiler"],
      name: "opens endings and spoilers together and focuses the position error first",
      reveal: {
        focus: { field: "bookState.endedAudio", kind: "field" },
        sections: ["positions", "endings", "spoilers"],
      },
    },
  ])("$name", ({ fields, reveal }) => {
    expect(planCreateErrorReveal({ bookContextKind: "choice", fields })).toEqual(reveal);
  });

  it.each<{ fields: readonly RelationshipFormField[]; order: string }>([
    { fields: ["type", "bookState.description"], order: "in form order" },
    { fields: ["bookState.description", "type"], order: "out of form order" },
  ])(
    "focuses the type ahead of the description and opens the state for errors $order",
    ({ fields }) => {
      expect(planCreateErrorReveal({ bookContextKind: "choice", fields })).toEqual({
        focus: { field: "type", kind: "field" },
        sections: ["state"],
      });
    },
  );

  it("reveals nothing when no field has an error", () => {
    expect(planCreateErrorReveal({ bookContextKind: "choice", fields: [] })).toBeNull();
  });

  it.each<RelationshipCreateBookContextKind>(["auto", "blocked", "fixed"])(
    "sends a book error to the pair when the book context is %s",
    (bookContextKind) => {
      expect(planCreateErrorReveal({ bookContextKind, fields: ["bookId"] })).toEqual({
        focus: { kind: "pair" },
        sections: [],
      });
    },
  );

  it("focuses the book field without opening a section when the author picks the book", () => {
    expect(planCreateErrorReveal({ bookContextKind: "choice", fields: ["bookId"] })).toEqual({
      focus: { field: "bookId", kind: "field" },
      sections: [],
    });
  });
});
