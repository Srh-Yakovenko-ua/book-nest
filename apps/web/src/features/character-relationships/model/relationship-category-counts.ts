import type { Nullable, RelationshipCategory, RelationshipCategoryCounts } from "@app/shared";

import { RelationshipCategorySchema } from "@app/shared";

export function toVisibleRelationshipCategories({
  selected,
  visibilityBasis,
}: {
  selected: readonly RelationshipCategory[];
  visibilityBasis: Nullable<RelationshipCategoryCounts>;
}): readonly RelationshipCategory[] {
  if (visibilityBasis === null) return RelationshipCategorySchema.options;

  return RelationshipCategorySchema.options.filter(
    (category) => visibilityBasis.byCategory[category] > 0 || selected.includes(category),
  );
}
