import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import enMessages from "@/messages/en.json";
import ukMessages from "@/messages/uk.json";

import type {
  RelationshipTypeCategoryFilter,
  RelationshipTypeOption,
} from "./relationship-type-options";

import {
  filterRelationshipTypeOptions,
  RELATIONSHIP_TYPE_PICKER,
} from "./relationship-type-options";
import { useRelationshipTypeOptionText } from "./use-relationship-type-option-text";

const catalogs = { en: enMessages, uk: ukMessages };

const STEP_PAIR: RelationshipTypeOption = {
  category: "family",
  inverse: "step_child_of",
  kind: "pair",
  type: "step_parent_of",
};

function optionTextIn(locale: keyof typeof catalogs) {
  const { result } = renderHook(() => useRelationshipTypeOptionText(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider locale={locale} messages={catalogs[locale]}>
        {children}
      </NextIntlClientProvider>
    ),
  });
  return result.current;
}

function searchIn({
  category = RELATIONSHIP_TYPE_PICKER.allCategories,
  locale,
  query,
}: {
  category?: RelationshipTypeCategoryFilter;
  locale: keyof typeof catalogs;
  query: string;
}): RelationshipTypeOption[] {
  return filterRelationshipTypeOptions({
    category,
    query,
    searchTermsOf: optionTextIn(locale).searchTerms,
  });
}

describe("useRelationshipTypeOptionText label", () => {
  it.each<{ label: string; locale: keyof typeof catalogs }>([
    { label: "Вітчим чи мачуха ↔ Пасинок чи падчерка", locale: "uk" },
    { label: "Stepparent of ↔ Stepchild of", locale: "en" },
  ])("labels the step pair in $locale with both type names", ({ label, locale }) => {
    expect(optionTextIn(locale).label(STEP_PAIR)).toBe(label);
  });

  it.each<{ label: string; option: RelationshipTypeOption }>([
    {
      label: "Брат чи сестра",
      option: { category: "family", kind: "symmetric", type: "sibling_of" },
    },
    { label: "Не довіряє", option: { category: "social", kind: "oneWay", type: "distrusts" } },
  ])("labels a single item by its own type name $label", ({ label, option }) => {
    expect(optionTextIn("uk").label(option)).toBe(label);
  });
});

describe("useRelationshipTypeOptionText search", () => {
  it.each([
    "Вітчим чи мачуха",
    "Пасинок чи падчерка",
    "мачуха",
    "падчерка",
    "вітчим",
    "пасинок",
    "МАЧУХА",
  ])("finds only the step pair for the uk query %s", (query) => {
    expect(searchIn({ locale: "uk", query })).toEqual([STEP_PAIR]);
  });

  it.each([
    "Stepparent of",
    "Stepchild of",
    "stepmother",
    "stepdaughter",
    "stepfather",
    "stepson",
    "STEPMOTHER",
  ])("finds only the step pair for the en query %s", (query) => {
    expect(searchIn({ locale: "en", query })).toEqual([STEP_PAIR]);
  });

  it("finds both parent pairs by a gendered child word that no type name contains", () => {
    const found = searchIn({ locale: "uk", query: "донька" });

    expect(found).toHaveLength(2);
    expect(found).toEqual(
      expect.arrayContaining([
        {
          category: "family",
          inverse: "biological_child_of",
          kind: "pair",
          type: "biological_parent_of",
        },
        {
          category: "family",
          inverse: "adoptive_child_of",
          kind: "pair",
          type: "adoptive_parent_of",
        },
      ]),
    );
  });

  it.each<{ category: RelationshipTypeCategoryFilter; found: RelationshipTypeOption[] }>([
    { category: "family", found: [STEP_PAIR] },
    { category: "social", found: [] },
  ])("limits a kin word search to $category", ({ category, found }) => {
    expect(searchIn({ category, locale: "uk", query: "мачуха" })).toEqual(found);
  });
});
