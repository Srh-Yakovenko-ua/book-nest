"use client";

import type { Nullable, RelationshipCategory } from "@app/shared";

import { useQueryStates } from "nuqs";

import {
  RELATIONSHIP_LIST_PARSERS,
  RELATIONSHIP_LIST_RESET,
  toRelationshipCategoryLink,
} from "./relationship-list-query";

export function useRelationshipListLink(): (category: Nullable<RelationshipCategory>) => void {
  const [, setState] = useQueryStates(RELATIONSHIP_LIST_PARSERS);

  return (category) => void setState((state) => toRelationshipCategoryLink({ category, state }));
}

export function useRelationshipListReset(): () => void {
  const [, setState] = useQueryStates(RELATIONSHIP_LIST_PARSERS);

  return () => void setState(RELATIONSHIP_LIST_RESET.criteria);
}
