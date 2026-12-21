import type { CharacterDetailsView, CharacterRevealFieldKey } from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { GlobalDetailsIntent } from "../domain/global-details-intent.js";
import type { CharacterDetailsRow } from "../infrastructure/characters.repository.js";

import { assertNever } from "../../../core/assert-never.js";
import { NotFoundError } from "../../../core/exceptions/errors.js";
import { selectVisibleAliases } from "../domain/alias-groups.js";
import { revealedFieldsOfIntent } from "../domain/global-details-intent.js";
import { resolveReadingContextWindow } from "../domain/reading-context-window.js";
import { selectVisibleForms } from "../domain/visible-forms.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { CharacterViewMapper } from "./character-view.mapper.js";
import { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

@Injectable()
export class CharacterDetailsAssembler {
  constructor(
    private readonly charactersRepository: CharactersRepository,
    private readonly viewMapper: CharacterViewMapper,
    private readonly scopeResolver: RelationshipReaderScopeResolver,
  ) {}

  async loadDetails(
    args: { bookId?: string; characterId: string; userId: string },
    tx: Prisma.TransactionClient,
  ): Promise<CharacterDetailsRow> {
    const row = await this.charactersRepository.findOwnedCharacterDetails(args, tx);
    if (row === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    return row;
  }

  async loadFullCharacterDetails({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<CharacterDetailsView> {
    const row = await this.charactersRepository.findOwnedCharacterDetails({ characterId, userId });
    if (row === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    return this.viewMapper.toDetailsView(row);
  }

  async loadMaskedCharacterDetails({
    characterId,
    contextBookId,
    revealFieldIds,
    userId,
  }: {
    characterId: string;
    contextBookId: string;
    revealFieldIds: CharacterRevealFieldKey[];
    userId: string;
  }): Promise<CharacterDetailsView> {
    const window = await resolveReadingContextWindow({
      bookReader: this.charactersRepository,
      contextBookId,
      notFoundCode: CHARACTER_ERROR_CODES.bookNotFound,
      userId,
    });
    const allowedBookIds = [...window.allowedBookIds];
    const row =
      allowedBookIds.length === 0
        ? null
        : await this.charactersRepository.findOwnedCharacterDetailsInBooks({
            allowedBookIds,
            characterId,
            userId,
          });
    if (row === null || row.bookAppearances.length === 0) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }

    const revealedFields = new Set(revealFieldIds);
    return this.viewMapper.toMaskedDetailsView({
      revealScope: { contextBookId, revealedFields },
      row,
      visibleAliases: selectVisibleAliases({ aliases: row.aliases, contextBookId, revealedFields }),
      visibleForms: selectVisibleForms({ forms: row.forms, revealedFields }),
    });
  }

  async loadMaskedGlobalCharacterDetails({
    characterId,
    intent,
    userId,
  }: {
    characterId: string;
    intent: GlobalDetailsIntent;
    userId: string;
  }): Promise<CharacterDetailsView> {
    const fullRow = await this.charactersRepository.findOwnedCharacterDetails({
      characterId,
      userId,
    });
    if (fullRow === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    const row = await this.selectGlobalAppearances({ intent, row: fullRow, userId });

    const revealedFields = revealedFieldsOfIntent(intent);
    return this.viewMapper.toMaskedDetailsView({
      revealScope: { contextBookId: null, revealedFields },
      row,
      visibleAliases: selectVisibleAliases({
        aliases: row.aliases,
        contextBookId: null,
        revealedFields,
      }),
      visibleForms: selectVisibleForms({ forms: row.forms, revealedFields }),
    });
  }

  private async selectGlobalAppearances({
    intent,
    row,
    userId,
  }: {
    intent: GlobalDetailsIntent;
    row: CharacterDetailsRow;
    userId: string;
  }): Promise<CharacterDetailsRow> {
    switch (intent.kind) {
      case "owner_edit":
        return row;
      case "reader":
        return this.selectReaderSourceAppearances({ row, userId });
      default:
        return assertNever(intent);
    }
  }

  private async selectReaderSourceAppearances({
    row,
    userId,
  }: {
    row: CharacterDetailsRow;
    userId: string;
  }): Promise<CharacterDetailsRow> {
    const aggregateBookIds = new Set(
      await this.scopeResolver.resolveAggregateBookIds({
        bookIds: row.bookAppearances.map((appearance) => appearance.bookId),
        userId,
      }),
    );
    const visibleAppearances = row.bookAppearances.filter((appearance) =>
      aggregateBookIds.has(appearance.bookId),
    );
    if (row.bookAppearances.length > 0 && visibleAppearances.length === 0) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    return { ...row, bookAppearances: visibleAppearances };
  }
}
