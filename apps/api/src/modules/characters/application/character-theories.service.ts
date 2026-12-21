import type {
  CharacterTheoriesQuery,
  CharacterTheoryView,
  CreateCharacterTheoryInput,
  Paginator,
  UpdateCharacterTheoryInput,
} from "@app/shared";

import { CHARACTER_THEORY_ERROR_CODES, normalizeSearch } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type {
  CreateTheoryData,
  TheoryListFilter,
  UpdateTheoryData,
} from "../infrastructure/character-theories.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { toCharacterTheoryView } from "../domain/character-theory.mapper.js";
import {
  collectUnreachableCharacterIds,
  resolveReadingContextWindow,
} from "../domain/reading-context-window.js";
import { CharacterTheoriesRepository } from "../infrastructure/character-theories.repository.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { CharacterAccessAsserter } from "./character-access.asserter.js";

type TheoryContextVisibility = {
  contextAllowedBookIds: string[] | undefined;
  unreachableCharacterIds: string[] | undefined;
};

@Injectable()
export class CharacterTheoriesService {
  constructor(
    private readonly characterTheoriesRepository: CharacterTheoriesRepository,
    private readonly charactersRepository: CharactersRepository,
    private readonly accessAsserter: CharacterAccessAsserter,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async create({
    input,
    userId,
  }: {
    input: CreateCharacterTheoryInput;
    userId: string;
  }): Promise<CharacterTheoryView> {
    await this.assertTargetsOwned({ input, userId });
    const data = this.buildCreateData({ input, userId });
    const created = await this.transactionRunner.run(async (tx) => {
      if (data.characterId !== null) {
        await this.accessAsserter.guardAgainstMerge({ userId }, tx);
        await this.assertCharacterOwned({ characterId: data.characterId, tx, userId });
      }
      return this.characterTheoriesRepository.create(data, tx);
    });
    return toCharacterTheoryView(created);
  }

  async list({
    query,
    userId,
  }: {
    query: CharacterTheoriesQuery;
    userId: string;
  }): Promise<Paginator<CharacterTheoryView>> {
    const visibility = await this.resolveContextVisibility({
      contextBookId: query.contextBookId,
      userId,
    });

    const filter: TheoryListFilter = {
      bookId: query.bookId,
      characterId: query.characterId,
      contextAllowedBookIds: visibility.contextAllowedBookIds,
      search: normalizeSearch(query.search),
      seriesId: query.seriesId,
      status: query.status,
      unreachableCharacterIds: visibility.unreachableCharacterIds,
      userId,
    };

    const [items, totalCount] = await Promise.all([
      this.characterTheoriesRepository.listTheories({
        filter,
        sort: query.sort,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
      }),
      this.characterTheoriesRepository.countTheories(filter),
    ]);

    return buildPaginator({
      items: items.map((theory) => toCharacterTheoryView(theory)),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async remove({ theoryId, userId }: { theoryId: string; userId: string }): Promise<void> {
    const deleted = await this.characterTheoriesRepository.deleteOwned({ theoryId, userId });
    if (deleted === 0) {
      throw new NotFoundError("Theory not found", { code: CHARACTER_THEORY_ERROR_CODES.notFound });
    }
  }

  async update({
    input,
    theoryId,
    userId,
  }: {
    input: UpdateCharacterTheoryInput;
    theoryId: string;
    userId: string;
  }): Promise<CharacterTheoryView> {
    const existing = await this.characterTheoriesRepository.findOwnedById({ theoryId, userId });
    if (existing === null) {
      throw new NotFoundError("Theory not found", { code: CHARACTER_THEORY_ERROR_CODES.notFound });
    }
    const updated = await this.characterTheoriesRepository.update({
      data: this.buildUpdateData(input),
      theoryId,
      userId,
    });
    return toCharacterTheoryView(updated);
  }

  private assertCharacterOwned({
    characterId,
    tx,
    userId,
  }: {
    characterId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    return this.accessAsserter.assertCharacterOwned(
      {
        characterId,
        notFoundCode: CHARACTER_THEORY_ERROR_CODES.characterNotFound,
        userId,
      },
      tx,
    );
  }

  private assertSeriesOwned({
    seriesId,
    userId,
  }: {
    seriesId: string;
    userId: string;
  }): Promise<void> {
    return this.accessAsserter.assertSeriesOwned({
      notFoundCode: CHARACTER_THEORY_ERROR_CODES.seriesNotFound,
      seriesId,
      userId,
    });
  }

  private async assertTargetsOwned({
    input,
    userId,
  }: {
    input: CreateCharacterTheoryInput;
    userId: string;
  }): Promise<void> {
    if (input.bookId !== null && input.bookId !== undefined) {
      await this.accessAsserter.assertBookOwned({
        bookId: input.bookId,
        notFoundCode: CHARACTER_THEORY_ERROR_CODES.bookNotFound,
        userId,
      });
    }
    if (input.seriesId !== null && input.seriesId !== undefined) {
      await this.assertSeriesOwned({ seriesId: input.seriesId, userId });
    }
  }

  private buildCreateData({
    input,
    userId,
  }: {
    input: CreateCharacterTheoryInput;
    userId: string;
  }): CreateTheoryData {
    return {
      bookId: input.bookId ?? null,
      characterId: input.characterId ?? null,
      isSpoiler: input.isSpoiler,
      seriesId: input.seriesId ?? null,
      status: input.status,
      text: input.text,
      userId,
    };
  }

  private buildUpdateData(input: UpdateCharacterTheoryInput): UpdateTheoryData {
    const data: UpdateTheoryData = {};
    if (input.text !== undefined) {
      data.text = input.text;
    }
    if (input.status !== undefined) {
      data.status = input.status;
    }
    if (input.isSpoiler !== undefined) {
      data.isSpoiler = input.isSpoiler;
    }
    return data;
  }

  private async resolveContextVisibility({
    contextBookId,
    userId,
  }: {
    contextBookId: string | undefined;
    userId: string;
  }): Promise<TheoryContextVisibility> {
    if (contextBookId === undefined) {
      return { contextAllowedBookIds: undefined, unreachableCharacterIds: undefined };
    }
    const [window, characterIds] = await Promise.all([
      resolveReadingContextWindow({
        bookReader: this.charactersRepository,
        contextBookId,
        notFoundCode: CHARACTER_THEORY_ERROR_CODES.bookNotFound,
        userId,
      }),
      this.characterTheoriesRepository.listTargetCharacterIds(userId),
    ]);
    const appearances = await this.charactersRepository.listAppearancesForCharacters({
      characterIds,
      userId,
    });
    return {
      contextAllowedBookIds: [...window.allowedBookIds],
      unreachableCharacterIds: [
        ...collectUnreachableCharacterIds({ appearances, characterIds, window }),
      ],
    };
  }
}
