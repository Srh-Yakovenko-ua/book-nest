"use client";

import { useQueryState, useQueryStates } from "nuqs";

import { characterDetailsParsers } from "./character-details-query";

const CHARACTER_FACTS_FILTER_PARSERS = {
  factBookId: characterDetailsParsers.factBookId,
  q: characterDetailsParsers.q,
};

const CHARACTER_HUB_LOCATION_PARSERS = {
  bookId: characterDetailsParsers.bookId,
  impressions: characterDetailsParsers.impressions,
  relContext: characterDetailsParsers.relContext,
  tab: characterDetailsParsers.tab,
};

export function useCharacterBookSelection() {
  return useQueryState("bookId", characterDetailsParsers.bookId.withOptions({ history: "push" }));
}

export function useCharacterBooksImpressionsFilter() {
  return useQueryState("impressions", characterDetailsParsers.impressions);
}

export function useCharacterDetailsTab() {
  return useQueryState("tab", characterDetailsParsers.tab);
}

export function useCharacterFactsFilters() {
  return useQueryStates(CHARACTER_FACTS_FILTER_PARSERS);
}

export function useCharacterHubLocation() {
  return useQueryStates(CHARACTER_HUB_LOCATION_PARSERS);
}
