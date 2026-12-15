import { describe, expect, it } from "vitest";

import type { FacetOption } from "@/components/facet-multiselect";

import type { NoteCharacterLabel, NoteCharacterLabelStatus } from "./notes-stable-facet-options";

import { noteCharacterLabel } from "./notes-stable-facet-options";

const PAUL_ID = "3a384c35-13e0-4a27-a532-85477e52f31d";
const LETO_ID = "86cbc75c-043f-406e-8d2e-4ae4b80c6330";

type BaseOptions = { options: FacetOption[] | undefined; status: NoteCharacterLabelStatus };

describe("noteCharacterLabel", () => {
  it("names the character from the base options before the contextual ones", () => {
    expect(
      noteCharacterLabel(PAUL_ID, {
        base: { options: [{ label: "Paul Atreides", value: PAUL_ID }], status: "success" },
        contextual: [{ count: 1, label: "Paul", value: PAUL_ID }],
      }),
    ).toEqual({ kind: "name", name: "Paul Atreides" });
  });

  it.each<BaseOptions>([
    { options: undefined, status: "loading" },
    { options: [{ label: "Leto", value: LETO_ID }], status: "success" },
    { options: undefined, status: "error" },
  ])("falls back to the contextual name when the base is $status without it", (base) => {
    expect(
      noteCharacterLabel(PAUL_ID, {
        base,
        contextual: [{ count: 1, label: "Paul", value: PAUL_ID }],
      }),
    ).toEqual({ kind: "name", name: "Paul" });
  });

  it.each<{ base: BaseOptions; expected: NoteCharacterLabel }>([
    {
      base: { options: [{ label: "Leto", value: LETO_ID }], status: "success" },
      expected: { kind: "unavailable" },
    },
    { base: { options: undefined, status: "loading" }, expected: { kind: "loading" } },
    { base: { options: undefined, status: "error" }, expected: { kind: "unknown" } },
  ])(
    "reports $expected.kind instead of the raw id when the base is $base.status without it",
    ({ base, expected }) => {
      expect(
        noteCharacterLabel(PAUL_ID, {
          base,
          contextual: [{ count: 2, label: "Leto", value: LETO_ID }],
        }),
      ).toEqual(expected);
    },
  );
});
