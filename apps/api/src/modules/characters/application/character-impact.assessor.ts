import type { BookCharacterUnlinkPreview, CharacterDeletionPreview } from "@app/shared";

import { CHARACTER_ERROR_CODES, DELETION_IMPACT } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { RelationshipReaderContext } from "../domain/relationship-reader-projection.js";
import type { ImpactRelationshipRow } from "../infrastructure/character-relationships.repository.js";
import type {
  CharacterDeletionImpact,
  CharacterUnlinkImpact,
} from "../infrastructure/characters.repository.js";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { fingerprintImpact } from "../../../core/impact-fingerprint.js";
import { countReaderSafeRelationships, stateBookIdsOf } from "../domain/character-impact.js";
import { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

type DeletionImpactRows = {
  counts: CharacterDeletionImpact;
  relationships: ImpactRelationshipRow[];
};

type UnlinkImpactRows = {
  context: RelationshipReaderContext;
  counts: CharacterUnlinkImpact;
  relationships: ImpactRelationshipRow[];
};

@Injectable()
export class CharacterImpactAssessor {
  constructor(
    private readonly charactersRepository: CharactersRepository,
    private readonly relationshipsRepository: CharacterRelationshipsRepository,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async assessDeletion(
    { characterId, userId }: { characterId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<CharacterDeletionPreview> {
    const { counts, relationships } = await this.loadDeletionImpact(
      { characterId, userId },
      client,
    );
    const context = await this.scopeResolver.resolveGlobal(
      { bookIds: stateBookIdsOf(relationships), userId },
      client,
    );
    const relationshipImpact = countReaderSafeRelationships({ context, relationships });
    const readerSafeScope = {
      ...counts,
      relationshipBookStateCount: relationshipImpact.bookStateCount,
      relationshipCount: relationshipImpact.relationshipCount,
    };
    return {
      ...readerSafeScope,
      expectedImpact: fingerprintImpact(readerSafeScope),
      hiddenScope: DELETION_IMPACT.hiddenScope,
    };
  }

  async assessUnlink(
    { bookId, characterId, userId }: { bookId: string; characterId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<BookCharacterUnlinkPreview> {
    const bookCharacter = await this.charactersRepository.findOwnedBookCharacter(
      { bookId, characterId, userId },
      client,
    );
    if (bookCharacter === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    const { context, counts, relationships } = await this.loadUnlinkImpact(
      { bookCharacterId: bookCharacter.id, bookId, characterId, userId },
      client,
    );
    const retained = countReaderSafeRelationships({ context, relationships });
    const readerSafeScope = {
      ...counts,
      retainedRelationshipBookStateCount: retained.bookStateCount,
    };
    return {
      ...readerSafeScope,
      expectedImpact: fingerprintImpact(readerSafeScope),
      hiddenScope: DELETION_IMPACT.hiddenScope,
    };
  }

  private async loadDeletionImpact(
    { characterId, userId }: { characterId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<DeletionImpactRows> {
    if (client === undefined) {
      const [counts, relationships] = await Promise.all([
        this.charactersRepository.countDeletionImpact({ characterId }),
        this.relationshipsRepository.findImpactRelationships({ characterId, userId }),
      ]);
      return { counts, relationships };
    }
    const counts = await this.charactersRepository.countDeletionImpact({ characterId }, client);
    const relationships = await this.relationshipsRepository.findImpactRelationships(
      { characterId, userId },
      client,
    );
    return { counts, relationships };
  }

  private async loadUnlinkImpact(
    {
      bookCharacterId,
      bookId,
      characterId,
      userId,
    }: { bookCharacterId: string; bookId: string; characterId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<UnlinkImpactRows> {
    const countArgs = { bookCharacterId, bookId, characterId };
    const contextArgs = { bookId, reader: undefined, userId };
    if (client === undefined) {
      const [counts, relationships, context] = await Promise.all([
        this.charactersRepository.countUnlinkImpact(countArgs),
        this.relationshipsRepository.findImpactRelationships({ characterId, userId }),
        this.scopeResolver.resolveBook(contextArgs),
      ]);
      return { context, counts, relationships };
    }
    const counts = await this.charactersRepository.countUnlinkImpact(countArgs, client);
    const relationships = await this.relationshipsRepository.findImpactRelationships(
      { characterId, userId },
      client,
    );
    const context = await this.scopeResolver.resolveBook(contextArgs, client);
    return { context, counts, relationships };
  }
}
