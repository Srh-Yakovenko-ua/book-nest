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

@Injectable()
export class CharacterAggregateFactsService {
  constructor(private readonly characterFactsRepository: CharacterFactsRepository) {}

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
    const scopedAppearances =
      query.bookId === undefined
        ? appearances
        : appearances.filter((appearance) => appearance.bookId === query.bookId);
    if (scopedAppearances.length === 0 && query.bookId !== undefined) {
      throw characterNotFoundError();
    }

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
}

function characterNotFoundError(): NotFoundError {
  return new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
}
