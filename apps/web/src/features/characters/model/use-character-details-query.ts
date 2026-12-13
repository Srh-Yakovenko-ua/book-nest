"use client";

import { useQueryState, useQueryStates } from "nuqs";

import { characterDetailsParsers } from "./character-details-query";

export function useCharacterBookSelection() {
  return useQueryState("bookId", characterDetailsParsers.bookId.withOptions({ history: "push" }));
}

export function useCharacterBooksImpressionsFilter() {
  return useQueryState("impressions", characterDetailsParsers.impressions);
}

export function useCharacterFactsSearch() {
  return useQueryState("q", characterDetailsParsers.q);
}

export function useCharacterHubLocation() {
  return useQueryStates(characterDetailsParsers);
}
