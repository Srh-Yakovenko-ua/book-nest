import type {
  CharacterAggregateFactsQuery,
  CharacterAggregateFactView,
  Paginator,
} from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type {
  CharacterReaderAppearanceRow,
  VisibleFactAppearance,
} from "../infrastructure/character-facts.repository.js";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { toCharacterAggregateFactView } from "../domain/character-fact.js";
import {
  collectReaderSafeSeriesIds,
  resolveReaderSafeBookRules,
} from "../domain/reader-safe-books.js";
import { CharacterFactsRepository } from "../infrastructure/character-facts.repository.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";

@Injectable()
export class CharacterAggregateFactsService {
  constructor(
    private readonly characterFactsRepository: CharacterFactsRepository,
    private readonly charactersRepository: CharactersRepository,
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
    const appearances = await this.characterFactsRepository.findCharacterReaderAppearances({
      characterId,
      userId,
    });
    if (appearances === null) {
      throw characterNotFoundError();
    }
    const scopedAppearances =
      query.bookId === undefined
        ? appearances
        : appearances.filter((appearance) => appearance.book.id === query.bookId);
    if (scopedAppearances.length === 0 && query.bookId !== undefined) {
      throw characterNotFoundError();
    }

    const visibleAppearances = await this.resolveVisibleAppearances({
      appearances: scopedAppearances,
      userId,
    });
    if (visibleAppearances.length === 0) {
      return buildPaginator({
        items: [],
        pageNumber: query.pageNumber,
        pageSize: query.pageSize,
        totalCount: 0,
      });
    }

    const scope = { appearances: visibleAppearances, search: query.q };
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

  private async resolveVisibleAppearances({
    appearances,
    userId,
  }: {
    appearances: CharacterReaderAppearanceRow[];
    userId: string;
  }): Promise<VisibleFactAppearance[]> {
    const books = appearances.map((appearance) => appearance.book);
    const seriesMembers = await this.charactersRepository.listSeriesBooksReadingContextBySeries({
      seriesIds: collectReaderSafeSeriesIds(books),
      userId,
    });
    const rules = resolveReaderSafeBookRules({ books, seriesMembers });
    return appearances.flatMap((appearance) => {
      const rule = rules.get(appearance.book.id);
      return rule === undefined ? [] : [{ bookCharacterId: appearance.id, rule }];
    });
  }
}

function characterNotFoundError(): NotFoundError {
  return new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
}
