"use client";

import { useRef, useState } from "react";

import type { UseRelationshipListQueryResult } from "./use-relationship-list-query";

import { toRelationshipNoResultsReason } from "./relationship-list-query";

export type RelationshipNoResultsReset = {
  kind: "all" | "search";
  onReset: () => void;
};

export function useRelationshipListReset(query: UseRelationshipListQueryResult) {
  const [searchResetKey, setSearchResetKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const noResultsKind = toRelationshipNoResultsReason(query.state) === "search" ? "search" : "all";

  function clearCriteria() {
    setSearchResetKey((key) => key + 1);
    query.clearCriteria();
  }

  function resetFromNoResults() {
    if (noResultsKind === "search") {
      setSearchResetKey((key) => key + 1);
      query.setSearch("");
    } else {
      clearCriteria();
    }
    searchInputRef.current?.focus();
  }

  return {
    clearCriteria,
    noResultsReset: {
      kind: noResultsKind,
      onReset: resetFromNoResults,
    } satisfies RelationshipNoResultsReset,
    searchInputRef,
    searchResetKey,
  };
}
