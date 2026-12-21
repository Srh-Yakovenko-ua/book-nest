import type { CharacterFacetsQuery } from "@app/shared";

import { normalizeSearch } from "@app/shared";

import type { GlobalCharacterFilter } from "../infrastructure/characters.repository.js";

export function toGlobalFilter({
  duplicateNormalizedNames,
  multipleBookCharacterIds,
  query,
  sourceBookIds,
  userId,
}: {
  duplicateNormalizedNames: string[] | undefined;
  multipleBookCharacterIds: string[] | undefined;
  query: CharacterFacetsQuery;
  sourceBookIds: string[];
  userId: string;
}): GlobalCharacterFilter {
  return {
    archived: query.archived ?? false,
    attitudes: query.attitude,
    bookId: query.bookId,
    contextBookId: query.contextBookId,
    duplicateNormalizedNames,
    favorite: query.favorite,
    genders: query.gender,
    groupIds: query.groupId,
    hasPersonalImpression: query.hasPersonalImpression,
    hasSpoilers: query.hasSpoilers,
    importances: query.importance,
    multipleBookCharacterIds,
    roleTypes: query.role,
    search: normalizeSearch(query.q),
    seriesId: query.seriesId,
    sourceBookIds,
    speciesIds: query.speciesId,
    tagIds: query.tagId,
    userId,
  };
}
