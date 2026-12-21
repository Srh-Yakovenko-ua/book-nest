import type { CharacterFacetsQuery } from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { GlobalCharacterFilter } from "../infrastructure/characters.repository.js";

import { toGlobalFilter } from "../domain/global-character-filter.js";
import { resolveReadingContextWindow } from "../domain/reading-context-window.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

@Injectable()
export class GlobalCharacterFilterResolver {
  constructor(
    private readonly charactersRepository: CharactersRepository,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async resolve({
    query,
    userId,
  }: {
    query: CharacterFacetsQuery;
    userId: string;
  }): Promise<GlobalCharacterFilter> {
    const sourceBookIds = await this.resolveSourceBookIds({
      contextBookId: query.contextBookId,
      userId,
    });
    const [duplicateNormalizedNames, multipleBookCharacterIds] = await Promise.all([
      query.possibleDuplicates
        ? this.charactersRepository.findDuplicateNormalizedNames({
            archived: query.archived ?? false,
            sourceBookIds,
            userId,
          })
        : undefined,
      query.multipleBooks === true
        ? this.charactersRepository.listMultipleBookCharacterIds({ sourceBookIds, userId })
        : undefined,
    ]);
    return toGlobalFilter({
      duplicateNormalizedNames,
      multipleBookCharacterIds,
      query,
      sourceBookIds,
      userId,
    });
  }

  async resolveSourceBookIds({
    contextBookId,
    userId,
  }: {
    contextBookId: string | undefined;
    userId: string;
  }): Promise<string[]> {
    if (contextBookId === undefined) {
      return this.scopeResolver.resolveAggregateBookIds({ bookIds: undefined, userId });
    }
    const window = await resolveReadingContextWindow({
      bookReader: this.charactersRepository,
      contextBookId,
      notFoundCode: CHARACTER_ERROR_CODES.bookNotFound,
      userId,
    });
    return [...window.allowedBookIds];
  }
}
