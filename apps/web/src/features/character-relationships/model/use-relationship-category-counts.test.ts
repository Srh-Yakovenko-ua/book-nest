import type { Nullable, RelationshipCategoryCounts } from "@app/shared";

import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RelationshipListCriteria } from "./relationship-list-query";
import type { RelationshipScopeKey } from "./relationship-scope";

import { RELATIONSHIP_LIST_DEFAULT_CRITERIA } from "./relationship-list-query";
import { useRelationshipCategoryCounts } from "./use-relationship-category-counts";

type CountsInput = {
  counts: Nullable<RelationshipCategoryCounts>;
  criteria?: RelationshipListCriteria;
  scopeKey: RelationshipScopeKey;
};

const COUNTS: RelationshipCategoryCounts = {
  all: 3,
  byCategory: {
    conflict: 1,
    custom: 0,
    family: 2,
    hierarchy: 0,
    mentorship: 0,
    romantic: 0,
    social: 0,
    supernatural: 0,
  },
};

const SEARCH: RelationshipListCriteria = { ...RELATIONSHIP_LIST_DEFAULT_CRITERIA, q: "ciri" };

function renderCounts(initialProps: CountsInput) {
  return renderHook(
    ({ counts, criteria = RELATIONSHIP_LIST_DEFAULT_CRITERIA, scopeKey }: CountsInput) =>
      useRelationshipCategoryCounts({ counts, criteria, scopeKey }),
    { initialProps },
  );
}

function scopeIn(contextBookId: Nullable<string>): RelationshipScopeKey {
  return { contextBookId, kind: "character", scopeId: "char-1" };
}

describe("useRelationshipCategoryCounts", () => {
  it("keeps the categories of the scope while its next criteria load", () => {
    const { rerender, result } = renderCounts({ counts: COUNTS, scopeKey: scopeIn("book-1") });

    rerender({ counts: null, criteria: SEARCH, scopeKey: scopeIn("book-1") });

    expect(result.current).toEqual({ counts: null, visibilityBasis: COUNTS });
  });

  it("keeps the counts while the same criteria load again", () => {
    const { rerender, result } = renderCounts({ counts: COUNTS, scopeKey: scopeIn("book-1") });

    rerender({ counts: null, scopeKey: scopeIn("book-1") });

    expect(result.current).toEqual({ counts: COUNTS, visibilityBasis: COUNTS });
  });

  it.each([
    { name: "another book", scopeKey: scopeIn("book-2") },
    { name: "every book", scopeKey: scopeIn(null) },
  ])("forgets the categories of the previous book in $name", ({ scopeKey }) => {
    const { rerender, result } = renderCounts({ counts: COUNTS, scopeKey: scopeIn("book-1") });

    rerender({ counts: null, scopeKey });

    expect(result.current).toEqual({ counts: null, visibilityBasis: null });
  });
});
