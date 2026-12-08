import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { RelationshipEditAdvancedSummary } from "./relationship-edit-advanced";
import type { RelationshipFormField } from "./relationship-form-schema";

import {
  hasRelationshipEditAdvancedError,
  isRelationshipEditAdvancedField,
  toRelationshipEditAdvancedSummary,
} from "./relationship-edit-advanced";

type AdvancedErrorCase = {
  hasError: boolean;
  invalid: readonly RelationshipFormField[];
  name: string;
};

type SummaryCase = {
  isCanonical: boolean;
  name: string;
  sourceLabel: string;
  summary: Nullable<RelationshipEditAdvancedSummary>;
  targetLabel: string;
};

describe("toRelationshipEditAdvancedSummary", () => {
  it.each<SummaryCase>([
    {
      isCanonical: true,
      name: "a canonical relationship without roles",
      sourceLabel: "",
      summary: "canonical",
      targetLabel: "",
    },
    {
      isCanonical: false,
      name: "a source role alone",
      sourceLabel: "Наставник",
      summary: "labels",
      targetLabel: "",
    },
    {
      isCanonical: false,
      name: "a target role alone",
      sourceLabel: "",
      summary: "labels",
      targetLabel: "Учениця",
    },
    {
      isCanonical: true,
      name: "a canonical relationship with roles",
      sourceLabel: "Наставник",
      summary: "canonicalAndLabels",
      targetLabel: "Учениця",
    },
    {
      isCanonical: false,
      name: "no advanced data",
      sourceLabel: "",
      summary: null,
      targetLabel: "",
    },
    {
      isCanonical: false,
      name: "roles of only whitespace",
      sourceLabel: "   ",
      summary: null,
      targetLabel: " \t",
    },
  ])("R04 summarizes $name as $summary", ({ isCanonical, sourceLabel, summary, targetLabel }) => {
    expect(toRelationshipEditAdvancedSummary({ isCanonical, sourceLabel, targetLabel })).toBe(
      summary,
    );
  });
});

describe("isRelationshipEditAdvancedField", () => {
  it.each<RelationshipFormField>(["isCanonical", "sourceLabel", "targetLabel"])(
    "R04 places %s in the advanced settings",
    (field) => {
      expect(isRelationshipEditAdvancedField(field)).toBe(true);
    },
  );

  it.each<RelationshipFormField>([
    "type",
    "customType",
    "category",
    "bookId",
    "bookState.description",
    "bookState.status",
  ])("R04 keeps %s out of the advanced settings", (field) => {
    expect(isRelationshipEditAdvancedField(field)).toBe(false);
  });
});

describe("hasRelationshipEditAdvancedError", () => {
  it.each<AdvancedErrorCase>([
    { hasError: true, invalid: ["targetLabel"], name: "an invalid target role" },
    { hasError: true, invalid: ["customType", "sourceLabel"], name: "an invalid source role" },
    {
      hasError: false,
      invalid: ["type", "customType", "bookState.description"],
      name: "errors outside the advanced settings only",
    },
    { hasError: false, invalid: [], name: "no errors" },
  ])("R04 R10 reads $name as $hasError", ({ hasError, invalid }) => {
    expect(hasRelationshipEditAdvancedError((field) => invalid.includes(field))).toBe(hasError);
  });
});
