import { z } from "zod";

import { collapseSpaces, paginationQueryFields } from "./common.js";
import { NoHtmlString } from "./internal.js";

export const TAXONOMY_INPUT_LIMITS = {
  nameMax: 100,
  nameMin: 2,
} as const;

export const TaxonomyNameSchema = z
  .string()
  .transform(collapseSpaces)
  .pipe(
    NoHtmlString.min(TAXONOMY_INPUT_LIMITS.nameMin, "Name must be at least 2 characters long").max(
      TAXONOMY_INPUT_LIMITS.nameMax,
      "Name must be at most 100 characters long",
    ),
  );

export const TaxonomySearchPaginationQuerySchema = z.object({
  ...paginationQueryFields({ pageSizeDefault: 10 }),
  search: z.string().trim().max(TAXONOMY_INPUT_LIMITS.nameMax).optional(),
});

export type TaxonomySearchPaginationQuery = z.infer<typeof TaxonomySearchPaginationQuerySchema>;

export const CatalogLocaleSchema = z.enum(["en", "uk"]);

export type CatalogLocale = z.infer<typeof CatalogLocaleSchema>;
