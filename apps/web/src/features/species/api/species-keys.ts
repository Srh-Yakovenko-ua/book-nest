import type {
  SpeciesControllerBrowseParams,
  SpeciesControllerCandidatesParams,
  SpeciesControllerListOwnParams,
  SpeciesControllerSearchParams,
} from "@/shared/api/generated/model";

import { canonicalIdSet } from "@/lib/query-keys";

const SPECIES_ROOT = "/api/species";

export const speciesKeys = {
  all: [SPECIES_ROOT] as const,
  browse: (params: Omit<SpeciesControllerBrowseParams, "pageNumber">) =>
    [SPECIES_ROOT, "browse", params] as const,
  byIds: (params: SpeciesControllerSearchParams) =>
    [
      SPECIES_ROOT,
      "by-ids",
      params.ids === undefined ? params : { ...params, ids: canonicalIdSet(params.ids) },
    ] as const,
  candidates: (params: SpeciesControllerCandidatesParams) =>
    [SPECIES_ROOT, "candidates", params] as const,
  deletionPreview: (speciesId: string) => [SPECIES_ROOT, "deletion-preview", speciesId] as const,
  own: (params: SpeciesControllerListOwnParams) => [SPECIES_ROOT, "own", params] as const,
  search: (params: SpeciesControllerSearchParams) => [SPECIES_ROOT, "search", params] as const,
};
