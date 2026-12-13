import type { RelationshipCategory, RelationshipCategoryCounts } from "@app/shared";

import { RelationshipCategorySchema } from "@app/shared";

import type { RelationshipCategoryCountRow } from "../infrastructure/character-relationships-list.repository.js";

export function toCategoryCounts(rows: RelationshipCategoryCountRow[]): RelationshipCategoryCounts {
  const countByCategory = new Map(rows.map((row) => [row.category, row.count]));
  const byCategory = Object.fromEntries(
    RelationshipCategorySchema.options.map((category) => [
      category,
      countByCategory.get(category) ?? 0,
    ]),
  ) as Record<RelationshipCategory, number>;
  return {
    all: rows.reduce((total, row) => total + row.count, 0),
    byCategory,
  };
}
