"use client";

import type { Nullable, RelationshipCategoryCounts } from "@app/shared";

import { useState } from "react";

import type { RelationshipListCriteria } from "./relationship-list-query";
import type { RelationshipScopeKey } from "./relationship-scope";

type RelationshipCategoryCountsState = {
  counts: Nullable<RelationshipCategoryCounts>;
  visibilityBasis: Nullable<RelationshipCategoryCounts>;
};

type RememberedCategoryCounts = {
  counts: RelationshipCategoryCounts;
  countsKey: string;
};

type UseRelationshipCategoryCountsOptions = {
  counts: Nullable<RelationshipCategoryCounts>;
  criteria: RelationshipListCriteria;
  scopeKey: RelationshipScopeKey;
};

export function useRelationshipCategoryCounts({
  counts,
  criteria,
  scopeKey,
}: UseRelationshipCategoryCountsOptions): RelationshipCategoryCountsState {
  const countsKey = toCategoryCountsKey({ criteria, scopeKey });
  const [remembered, setRemembered] = useState<Nullable<RememberedCategoryCounts>>(null);

  const isRemembered =
    remembered !== null && remembered.counts === counts && remembered.countsKey === countsKey;

  if (counts !== null && !isRemembered) setRemembered({ counts, countsKey });

  if (counts !== null) return { counts, visibilityBasis: counts };

  return {
    counts: remembered?.countsKey === countsKey ? remembered.counts : null,
    visibilityBasis: remembered?.counts ?? null,
  };
}

function toCategoryCountsKey({
  criteria,
  scopeKey,
}: {
  criteria: RelationshipListCriteria;
  scopeKey: RelationshipScopeKey;
}): string {
  const { categories: _categories, sort: _sort, ...countedCriteria } = criteria;
  return JSON.stringify({ countedCriteria, scopeKey });
}
