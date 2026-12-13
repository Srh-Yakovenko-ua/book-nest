"use client";

import type { Nullable, RelationshipCategory } from "@app/shared";

import { useQueryStates } from "nuqs";

import { historyStepFor } from "@/lib/history-step";

import { RELATIONSHIP_LIST_PARSERS, RELATIONSHIP_LIST_RESET } from "./relationship-list-query";

type RelationshipListNavigation = {
  bookFilterId: Nullable<string>;
  clearBookFilter: () => void;
  resetCriteriaToCategory: (category: Nullable<RelationshipCategory>) => void;
};

export function useRelationshipListNavigation(): RelationshipListNavigation {
  const [state, setState] = useQueryStates(RELATIONSHIP_LIST_PARSERS);

  function resetCriteriaToCategory(category: Nullable<RelationshipCategory>) {
    const patch = {
      ...RELATIONSHIP_LIST_RESET.criteria,
      relCat: category === null ? null : [category],
    };
    const history = historyStepFor({ parsers: RELATIONSHIP_LIST_PARSERS, patch, state });
    void setState(patch, { history });
  }

  return {
    bookFilterId: state.relBook,
    clearBookFilter: () => void setState({ relBook: null }),
    resetCriteriaToCategory,
  };
}
