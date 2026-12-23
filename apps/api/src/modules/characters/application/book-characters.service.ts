import type {
  BookCharacterDetailsQuery,
  BookCharacterRosterItem,
  BookCharactersQuery,
  BookCharacterSummaryQuery,
  BookCharacterSummaryView,
  BookCharacterUnlinkPreview,
  CharacterDetailsView,
  CharacterSuggestionsQuery,
  CharacterSuggestionsView,
  CreateCharacterInBook,
  Nullable,
  Paginator,
  ReadingContextQuery,
  UpdateBookCharacter,
} from "@app/shared";

import { CHARACTER_ERROR_CODES, CHARACTER_SUMMARY_TOP_LIMIT, normalizeSearch } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { ReadingContextWindow, RosterVisibility } from "../domain/reading-context-window.js";
import type { SuggestionExclusions } from "../domain/suggestion-exclusions.js";
import type { CreateBookCharacterData } from "../infrastructure/characters.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { isImpactConsented } from "../../../core/impact-fingerprint.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { rethrowUniqueConstraintAs } from "../../../core/prisma-errors.js";
import {
  buildBookCharacterData,
  buildBookCharacterUpdateData,
  buildReplaceRoles,
} from "../domain/book-character-write.js";
import { unlinkRemovalScope } from "../domain/character-impact.js";
import { buildBookCharacterSummary } from "../domain/character-summary.js";
import { buildCharacterData, buildReplaceAliases } from "../domain/character-write.js";
import {
  isBookWithinReadingContextWindow,
  resolveReadingContextWindow,
  UNGATED_ROSTER_VISIBILITY,
  UNRESTRICTED_READING_CONTEXT_WINDOW,
} from "../domain/reading-context-window.js";
import {
  buildSuggestionExclusions,
  NO_SUGGESTION_EXCLUSIONS,
} from "../domain/suggestion-exclusions.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { CharacterAccessAsserter } from "./character-access.asserter.js";
import { CharacterDetailsAssembler } from "./character-details.assembler.js";
import { CharacterImpactAssessor } from "./character-impact.assessor.js";
import { CharacterViewMapper } from "./character-view.mapper.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

@Injectable()
export class BookCharactersService {
  constructor(
    private readonly charactersRepository: CharactersRepository,
    private readonly transactionRunner: TransactionRunner,
    private readonly viewMapper: CharacterViewMapper,
    private readonly detailsAssembler: CharacterDetailsAssembler,
    private readonly accessAsserter: CharacterAccessAsserter,
    private readonly impactAssessor: CharacterImpactAssessor,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async bookCharacterSuggestions({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: CharacterSuggestionsQuery;
    userId: string;
  }): Promise<CharacterSuggestionsView> {
    const context = await this.charactersRepository.findOwnedBookContext({ bookId, userId });
    if (context === null) {
      throw new NotFoundError("Book not found", { code: CHARACTER_ERROR_CODES.bookNotFound });
    }
    const [window, aggregateBookIds] = await Promise.all([
      this.resolveReadingContextWindowFor({ query, userId }),
      this.scopeResolver.resolveAggregateBookIds({ bookIds: undefined, userId }),
    ]);
    const exclusions = await this.resolveSuggestionExclusions({
      seriesId: context.seriesId,
      userId,
      window,
    });
    const windowBookIds = window.kind === "context_books" ? [...window.allowedBookIds] : [];
    const rows = await this.charactersRepository.listSuggestions({
      bookId,
      exclusions,
      limit: query.limit,
      search: normalizeSearch(query.q),
      seriesId: context.seriesId,
      sourceBookIds: [...new Set([...aggregateBookIds, ...windowBookIds])],
      userId,
    });
    return { suggestions: rows.map((row) => this.viewMapper.toGlobalSummaryView(row)) };
  }

  async bookCharacterSummary({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: BookCharacterSummaryQuery;
    userId: string;
  }): Promise<BookCharacterSummaryView> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });
    const visibility = await this.resolveRosterVisibility({ bookId, query, userId });

    const [aggregate, topRows] = await Promise.all([
      this.charactersRepository.aggregateBookCharacterSummary({ bookId, userId, visibility }),
      this.charactersRepository.listTopBookCharacters({
        bookId,
        limit: CHARACTER_SUMMARY_TOP_LIMIT,
        userId,
        visibility,
      }),
    ]);

    return buildBookCharacterSummary({
      bookId,
      byImportanceEntries: aggregate.byImportance,
      favoritesCount: aggregate.favoritesCount,
      povCount: aggregate.povCount,
      topCandidates: topRows.map((row) => this.viewMapper.toSummaryView(row)),
      totalVisibleCharacters: aggregate.totalVisibleCharacters,
    });
  }

  async createInBook({
    bookId,
    input,
    userId,
  }: {
    bookId: string;
    input: CreateCharacterInBook;
    userId: string;
  }): Promise<CharacterDetailsView> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });

    const detailsRow = await this.transactionRunner.run(async (tx) => {
      await this.accessAsserter.guardAgainstMerge({ userId }, tx);
      const characterId = await this.resolveCharacterForBook({ bookId, input, tx, userId });

      const bookCharacterData = buildBookCharacterData({
        bookId,
        characterId,
        profile: input.bookProfile,
      });
      await this.accessAsserter.assertMediaOwned({
        mediaId: bookCharacterData.portraitMediaId,
        userId,
      });
      await this.accessAsserter.assertSpeciesReferenceable(
        { speciesId: bookCharacterData.speciesOverrideId, userId },
        tx,
      );
      await this.insertBookCharacter({ data: bookCharacterData, tx });

      return this.detailsAssembler.loadDetails({ bookId, characterId, userId }, tx);
    });

    return this.viewMapper.toDetailsView(detailsRow);
  }

  async getBookCharacterDetails({
    bookId,
    characterId,
    query,
    userId,
  }: {
    bookId: string;
    characterId: string;
    query: BookCharacterDetailsQuery;
    userId: string;
  }): Promise<CharacterDetailsView> {
    const view = await this.detailsAssembler.loadMaskedCharacterDetails({
      characterId,
      contextBookId: bookId,
      revealFieldIds: query.revealFieldIds ?? [],
      userId,
    });
    if (!view.appearances.some((appearance) => appearance.bookId === bookId)) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    return view;
  }

  async insertBookCharacter({
    data,
    tx,
  }: {
    data: CreateBookCharacterData;
    tx: Prisma.TransactionClient;
  }): Promise<void> {
    try {
      await this.charactersRepository.createBookCharacter(data, tx);
    } catch (error) {
      rethrowUniqueConstraintAs({
        error,
        toError: () =>
          new ConflictError("Character is already linked to this book", {
            code: CHARACTER_ERROR_CODES.alreadyLinkedToBook,
          }),
      });
    }
  }

  async listBookRoster({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: BookCharactersQuery;
    userId: string;
  }): Promise<Paginator<BookCharacterRosterItem>> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });
    const visibility = await this.resolveRosterVisibility({ bookId, query, userId });
    const filter = {
      bookId,
      characterIds: query.characterIds === undefined ? undefined : [...new Set(query.characterIds)],
      favoritesOnly: query.favoritesOnly ?? false,
      importance: [...new Set(query.importance)],
      povOnly: query.povOnly ?? false,
      search: normalizeSearch(query.search),
      userId,
      visibility,
    };

    const [items, totalCount] = await Promise.all([
      this.charactersRepository.listRoster({
        ...filter,
        ...pageSlice({ pageNumber: query.pageNumber, pageSize: query.pageSize }),
        sort: query.sort,
      }),
      this.charactersRepository.countRoster(filter),
    ]);

    return buildPaginator({
      items: items.map((row) => this.viewMapper.toRosterItem(row)),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async unlink({
    bookId,
    characterId,
    expectedImpact,
    userId,
  }: {
    bookId: string;
    characterId: string;
    expectedImpact?: string;
    userId: string;
  }): Promise<void> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });

    await this.transactionRunner.run(async (tx) => {
      const locked = await this.charactersRepository.lockActiveOwnedForDeletion(
        { characterId, userId },
        tx,
      );
      if (!locked) {
        throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
      }
      const bookCharacter = await this.charactersRepository.findOwnedBookCharacter(
        { bookId, characterId, userId },
        tx,
      );
      if (bookCharacter === null) {
        throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
      }
      const preview = await this.impactAssessor.assessUnlink({ bookId, characterId, userId }, tx);
      const consented = isImpactConsented({
        currentImpact: preview.expectedImpact,
        expectedImpact,
        removalScope: unlinkRemovalScope(preview),
      });
      if (!consented) {
        throw new ConflictError("The character unlink impact changed", {
          code: CHARACTER_ERROR_CODES.impactChanged,
          details: { preview },
        });
      }
      await this.charactersRepository.deleteBookCharacter(
        { bookCharacterId: bookCharacter.id },
        tx,
      );
      await this.charactersRepository.replaceAliases({ aliases: [], bookId, characterId }, tx);
    });
  }

  async unlinkPreview({
    bookId,
    characterId,
    userId,
  }: {
    bookId: string;
    characterId: string;
    userId: string;
  }): Promise<BookCharacterUnlinkPreview> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });
    return this.impactAssessor.assessUnlink({ bookId, characterId, userId });
  }

  async updateBook({
    bookId,
    characterId,
    input,
    userId,
  }: {
    bookId: string;
    characterId: string;
    input: UpdateBookCharacter;
    userId: string;
  }): Promise<CharacterDetailsView> {
    await this.accessAsserter.assertBookOwned({ bookId, userId });

    const detailsRow = await this.transactionRunner.run(async (tx) => {
      await this.accessAsserter.guardAgainstMerge({ userId }, tx);
      const bookCharacter = await this.charactersRepository.findOwnedBookCharacter(
        { bookId, characterId, userId },
        tx,
      );
      if (bookCharacter === null) {
        throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
      }

      if (input.portraitMediaId !== undefined) {
        await this.accessAsserter.assertMediaOwned({
          mediaId: input.portraitMediaId ?? null,
          userId,
        });
      }
      if (input.tagIds !== undefined) {
        await this.accessAsserter.assertTagsOwned({ tagIds: input.tagIds, userId }, tx);
      }
      await this.accessAsserter.assertSpeciesReferenceable(
        { speciesId: input.speciesOverrideId, userId },
        tx,
      );

      await this.charactersRepository.updateBookCharacter(
        {
          bookCharacterId: bookCharacter.id,
          data: buildBookCharacterUpdateData({ input, stored: bookCharacter }),
        },
        tx,
      );

      if (input.roles !== undefined) {
        await this.charactersRepository.replaceRoles(
          { bookCharacterId: bookCharacter.id, roles: buildReplaceRoles(input.roles) },
          tx,
        );
      }
      if (input.aliases !== undefined) {
        await this.charactersRepository.replaceAliases(
          {
            aliases: buildReplaceAliases({ aliases: input.aliases, bookId }),
            bookId,
            characterId,
          },
          tx,
        );
      }
      if (input.tagIds !== undefined) {
        await this.charactersRepository.replaceCharacterTags(
          { characterId, tagIds: [...new Set(input.tagIds)] },
          tx,
        );
      }

      return this.detailsAssembler.loadDetails({ bookId, characterId, userId }, tx);
    });

    return this.viewMapper.toDetailsView(detailsRow);
  }

  private async resolveCharacterForBook({
    bookId,
    input,
    tx,
    userId,
  }: {
    bookId: string;
    input: CreateCharacterInBook;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<string> {
    if (input.mode === "new") {
      const characterData = buildCharacterData({ input: input.character, userId });
      await this.accessAsserter.assertMediaOwned({ mediaId: characterData.avatarMediaId, userId });
      await this.accessAsserter.assertAliasBooksOwned({ aliases: input.character.aliases, userId });
      await this.accessAsserter.assertSpeciesReferenceable(
        { speciesId: characterData.speciesId, userId },
        tx,
      );
      const created = await this.charactersRepository.createCharacter(characterData, tx);
      return created.id;
    }

    const owned = await this.charactersRepository.findOwnedCharacterBare(
      { characterId: input.characterId, userId },
      tx,
    );
    if (owned === null) {
      throw new NotFoundError("Character not found", {
        code: CHARACTER_ERROR_CODES.ownershipMismatch,
      });
    }

    const alreadyLinked = await this.charactersRepository.existsLink(
      { bookId, characterId: input.characterId },
      tx,
    );
    if (alreadyLinked) {
      throw new ConflictError("Character is already linked to this book", {
        code: CHARACTER_ERROR_CODES.alreadyLinkedToBook,
      });
    }

    return input.characterId;
  }

  private resolveReadingContextWindowFor({
    query,
    userId,
  }: {
    query: ReadingContextQuery;
    userId: string;
  }): Promise<ReadingContextWindow> {
    if (query.contextBookId === undefined) {
      return Promise.resolve(UNRESTRICTED_READING_CONTEXT_WINDOW);
    }
    return resolveReadingContextWindow({
      bookReader: this.charactersRepository,
      contextBookId: query.contextBookId,
      notFoundCode: CHARACTER_ERROR_CODES.bookNotFound,
      userId,
    });
  }

  private async resolveRosterVisibility({
    bookId,
    query,
    userId,
  }: {
    bookId: string;
    query: ReadingContextQuery;
    userId: string;
  }): Promise<RosterVisibility> {
    const window = await this.resolveReadingContextWindowFor({ query, userId });
    if (!isBookWithinReadingContextWindow({ bookId, window })) {
      return { kind: "outside_context_window" };
    }
    return UNGATED_ROSTER_VISIBILITY;
  }

  private async resolveSuggestionExclusions({
    seriesId,
    userId,
    window,
  }: {
    seriesId: Nullable<string>;
    userId: string;
    window: ReadingContextWindow;
  }): Promise<SuggestionExclusions> {
    if (seriesId === null) {
      return NO_SUGGESTION_EXCLUSIONS;
    }
    const seriesAppearances = await this.charactersRepository.listSeriesScopedAppearances({
      seriesId,
      userId,
    });
    return buildSuggestionExclusions({ seriesAppearances, window });
  }
}
