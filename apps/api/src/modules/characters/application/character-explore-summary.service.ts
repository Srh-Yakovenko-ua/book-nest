import type { CharacterBookExploreSummaryView, CharacterExploreSummaryView } from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { GraphEdgeSource } from "../domain/character-graph.js";
import type { BookRelationshipCounts } from "../infrastructure/character-relationships-list.repository.js";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { BookNoteCountsService } from "../../notes/index.js";
import { computeExploreGraphFlags } from "../domain/character-explore-graph.js";
import { toCategoryCounts } from "../domain/relationship-category-counts.js";
import { CharacterFactsRepository } from "../infrastructure/character-facts.repository.js";
import { CharacterRelationshipsListRepository } from "../infrastructure/character-relationships-list.repository.js";
import { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import { toGraphEdgeSource } from "./graph-sources.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

@Injectable()
export class CharacterExploreSummaryService {
  constructor(
    private readonly characterFactsRepository: CharacterFactsRepository,
    private readonly bookNoteCountsService: BookNoteCountsService,
    private readonly relationshipsListRepository: CharacterRelationshipsListRepository,
    private readonly relationshipsRepository: CharacterRelationshipsRepository,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async getSummary({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<CharacterExploreSummaryView> {
    const appearances = await this.characterFactsRepository.findCharacterAppearances({
      characterId,
      userId,
    });
    if (appearances === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    if (appearances.length === 0) {
      return { books: [], characterId };
    }

    const appearanceBookIds = appearances.map((appearance) => appearance.bookId);
    const contextByBookId = await this.scopeResolver.resolveBooks({
      bookIds: appearanceBookIds,
      userId,
    });
    const bookIds = [...contextByBookId.keys()];
    const [factCounts, noteCounts, relationshipCounts, relationships] = await Promise.all([
      this.characterFactsRepository.countAggregateFactsByAppearance(
        appearances.map((appearance) => appearance.id),
      ),
      this.bookNoteCountsService.countCharacterNotesByBook({ bookIds, characterId, userId }),
      this.relationshipsListRepository.countVisibleByBook({
        characterId,
        readerBooks: [...contextByBookId.values()].flatMap((context) => [
          ...context.books.values(),
        ]),
        userId,
      }),
      this.relationshipsRepository.listRelationshipsInBooks({
        bookIds,
        participantId: characterId,
        userId,
      }),
    ]);

    const factsCountByAppearanceId = new Map(
      factCounts.map((row) => [row.bookCharacterId, row.count]),
    );
    const notesCountByBookId = new Map(noteCounts.map((row) => [row.bookId, row.count]));
    const relationshipCountsByBookId = new Map(relationshipCounts.map((row) => [row.bookId, row]));
    const edgesByBookId = groupEdgesByBook(relationships.map(toGraphEdgeSource));

    return {
      books: appearances.flatMap(({ bookId, id }) => {
        const readerContext = contextByBookId.get(bookId);
        if (readerContext === undefined) {
          return [];
        }
        return [
          {
            bookId,
            factsCount: factsCountByAppearanceId.get(id) ?? 0,
            graph: computeExploreGraphFlags({
              characterId,
              edges: edgesByBookId.get(bookId) ?? [],
              readerContext,
            }),
            notesCount: notesCountByBookId.get(bookId) ?? 0,
            relationships: toRelationshipsSummary(relationshipCountsByBookId.get(bookId)),
          },
        ];
      }),
      characterId,
    };
  }
}

function groupEdgesByBook(edges: GraphEdgeSource[]): Map<string, GraphEdgeSource[]> {
  const edgesByBookId = new Map<string, GraphEdgeSource[]>();
  for (const edge of edges) {
    for (const { bookId } of edge.bookStates) {
      const bookEdges = edgesByBookId.get(bookId);
      if (bookEdges === undefined) {
        edgesByBookId.set(bookId, [edge]);
      } else {
        bookEdges.push(edge);
      }
    }
  }
  return edgesByBookId;
}

function toRelationshipsSummary(
  counts: BookRelationshipCounts | undefined,
): CharacterBookExploreSummaryView["relationships"] {
  return {
    categoryCounts: toCategoryCounts(counts?.categoryCountRows ?? []),
    relatedCharacterCount: counts?.groupCount ?? 0,
    relationshipCount: counts?.relationshipCount ?? 0,
  };
}
