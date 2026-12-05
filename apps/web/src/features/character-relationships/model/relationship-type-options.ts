import type {
  CatalogRelationshipType,
  Nullable,
  RelationshipCategory,
  RelationshipType,
} from "@app/shared";

import {
  getInverseRelationshipType,
  getRelationshipTypeDirectionality,
  isCatalogRelationshipType,
  RELATIONSHIP_CATEGORY_TYPES,
  RelationshipCategorySchema,
  RelationshipTypeSchema,
} from "@app/shared";

export type RelationshipTypeCategoryFilter =
  StandardRelationshipCategory | typeof RELATIONSHIP_TYPE_PICKER.allCategories;

export type RelationshipTypeOption =
  | {
      category: StandardRelationshipCategory;
      inverse: CatalogRelationshipType;
      kind: "pair";
      type: CatalogRelationshipType;
    }
  | {
      category: StandardRelationshipCategory;
      kind: "oneWay" | "symmetric";
      type: CatalogRelationshipType;
    };

export type StandardRelationshipCategory = Exclude<RelationshipCategory, "custom">;

const STANDARD_RELATIONSHIP_CATEGORIES = RelationshipCategorySchema.options.filter(
  isStandardRelationshipCategory,
);

export const RELATIONSHIP_TYPE_PICKER = {
  allCategories: "all",
  categories: STANDARD_RELATIONSHIP_CATEGORIES,
  options: STANDARD_RELATIONSHIP_CATEGORIES.flatMap(toCategoryOptions),
} as const;

export function filterRelationshipTypeOptions({
  category,
  query,
  searchTermsOf,
}: {
  category: RelationshipTypeCategoryFilter;
  query: string;
  searchTermsOf: (option: RelationshipTypeOption) => readonly string[];
}): RelationshipTypeOption[] {
  const needle = query.trim().toLocaleLowerCase();
  return RELATIONSHIP_TYPE_PICKER.options.filter(
    (option) =>
      (category === RELATIONSHIP_TYPE_PICKER.allCategories || option.category === category) &&
      (needle === "" ||
        searchTermsOf(option).some((term) => term.toLocaleLowerCase().includes(needle))),
  );
}

export function findRelationshipTypeOption(
  type: Nullable<RelationshipType>,
): Nullable<RelationshipTypeOption> {
  if (type === null || !isCatalogRelationshipType(type)) return null;
  return (
    RELATIONSHIP_TYPE_PICKER.options.find((option) =>
      toRelationshipTypeOptionMembers(option).includes(type),
    ) ?? null
  );
}

export function toRelationshipTypeCategoryFilter(
  value: string,
): Nullable<RelationshipTypeCategoryFilter> {
  if (value === RELATIONSHIP_TYPE_PICKER.allCategories) {
    return RELATIONSHIP_TYPE_PICKER.allCategories;
  }
  return STANDARD_RELATIONSHIP_CATEGORIES.find((category) => category === value) ?? null;
}

export function toRelationshipTypeOptionMembers(
  option: RelationshipTypeOption,
): readonly CatalogRelationshipType[] {
  return option.kind === "pair" ? [option.type, option.inverse] : [option.type];
}

function isCanonicalPairMember({
  inverse,
  type,
}: {
  inverse: CatalogRelationshipType;
  type: CatalogRelationshipType;
}): boolean {
  const order = RelationshipTypeSchema.options;
  return order.indexOf(type) < order.indexOf(inverse);
}

function isStandardRelationshipCategory(
  category: RelationshipCategory,
): category is StandardRelationshipCategory {
  return category !== "custom";
}

function toCategoryOptions(category: StandardRelationshipCategory): RelationshipTypeOption[] {
  return RELATIONSHIP_CATEGORY_TYPES[category]
    .filter(isCatalogRelationshipType)
    .flatMap((type): RelationshipTypeOption[] => {
      if (getRelationshipTypeDirectionality(type) === "symmetric") {
        return [{ category, kind: "symmetric", type }];
      }
      const inverse = getInverseRelationshipType(type);
      if (inverse === null) return [{ category, kind: "oneWay", type }];
      return isCanonicalPairMember({ inverse, type })
        ? [{ category, inverse, kind: "pair", type }]
        : [];
    });
}
