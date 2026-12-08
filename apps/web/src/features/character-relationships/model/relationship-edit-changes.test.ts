import type { FormState } from "react-hook-form";

import { describe, expect, it } from "vitest";

import type { RelationshipFormInput } from "./relationship-form-schema";

import { hasRelationshipEditGeneralChanges } from "./relationship-edit-changes";

type DirtyFieldsCase = {
  dirtyFields: FormState<RelationshipFormInput>["dirtyFields"];
  name: string;
};

describe("hasRelationshipEditGeneralChanges", () => {
  it.each<DirtyFieldsCase>([
    { dirtyFields: { type: true }, name: "type" },
    { dirtyFields: { category: true }, name: "category" },
    { dirtyFields: { customType: true }, name: "custom type name" },
    { dirtyFields: { isCanonical: true }, name: "canonical flag" },
    { dirtyFields: { sourceLabel: true }, name: "source role" },
    { dirtyFields: { targetLabel: true }, name: "target role" },
    {
      dirtyFields: { bookId: true, bookState: { description: true }, isCanonical: true },
      name: "canonical flag next to a book change",
    },
  ])("R06 R10 counts a dirty $name as a general change", ({ dirtyFields }) => {
    expect(hasRelationshipEditGeneralChanges(dirtyFields)).toBe(true);
  });

  it.each<DirtyFieldsCase>([
    { dirtyFields: {}, name: "a clean form" },
    { dirtyFields: { bookId: true }, name: "a switched book" },
    {
      dirtyFields: { bookState: { description: true, status: true } },
      name: "edited book details",
    },
    {
      dirtyFields: { bookId: true, bookState: { introducedPage: true } },
      name: "a switched book with edited details",
    },
  ])("R06 R10 reads $name as no general change", ({ dirtyFields }) => {
    expect(hasRelationshipEditGeneralChanges(dirtyFields)).toBe(false);
  });
});
