import type {
  CharacterAggregateFactsQuery,
  CharacterAggregateFactView,
  Paginator,
} from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { toCharacterAggregateFactView } from "../domain/character-fact.js";
import { CharacterFactsRepository } from "../infrastructure/character-facts.repository.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

@Injectable()
export class CharacterAggregateFactsService {
  constructor(
    private readonly characterFactsRepository: CharacterFactsRepository,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async list({
    characterId,
    query,
    userId,
  }: {
    characterId: string;
    query: CharacterAggregateFactsQuery;
    userId: string;
  }): Promise<Paginator<CharacterAggregateFactView>> {
    const appearances = await this.characterFactsRepository.findCharacterAppearances({
      characterId,
      userId,
    });
    if (appearances === null) {
      throw characterNotFoundError();
    }
    const scopedAppearances = await this.resolveSourceAppearances({ appearances, query, userId });

    const scope = {
      bookCharacterIds: scopedAppearances.map((appearance) => appearance.id),
      search: query.q,
    };
    const [facts, totalCount] = await Promise.all([
      this.characterFactsRepository.listAggregateFacts({
        scope,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
      }),
      this.characterFactsRepository.countAggregateFacts(scope),
    ]);
    return buildPaginator({
      items: facts.map((fact) => toCharacterAggregateFactView(fact)),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  private async resolveSourceAppearances<Appearance extends { bookId: string }>({
    appearances,
    query,
    userId,
  }: {
    appearances: Appearance[];
    query: CharacterAggregateFactsQuery;
    userId: string;
  }): Promise<Appearance[]> {
    const { bookId } = query;
    if (bookId !== undefined) {
      const selected = appearances.filter((appearance) => appearance.bookId === bookId);
      if (selected.length === 0) {
        throw characterNotFoundError();
      }
      return selected;
    }
    const aggregateBookIds = new Set(
      await this.scopeResolver.resolveAggregateBookIds({
        bookIds: appearances.map((appearance) => appearance.bookId),
        userId,
      }),
    );
    return appearances.filter((appearance) => aggregateBookIds.has(appearance.bookId));
  }
}

function characterNotFoundError(): NotFoundError {
  return new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
}
