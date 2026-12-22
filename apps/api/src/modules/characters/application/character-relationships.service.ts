import type {
  CharacterRelationshipDeletionResultView,
  CharacterRelationshipDetailsView,
  CreateCharacterRelationship,
  Nullable,
  RelationshipDirectionality,
  RelationshipIdentity,
  RelationshipRuleFindingsDetails,
  RelationshipType,
  UpdateCharacterRelationship,
} from "@app/shared";

import {
  CHARACTER_RELATIONSHIP_CUSTOM_TYPE_LIMITS,
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  collapseSpaces,
  duplicateCandidateTypes,
  isCatalogRelationshipType,
  isDuplicateRelationship,
  normalizeName,
  RelationshipTypeSchema,
} from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { CharacterRelationshipModel } from "../../../generated/prisma/models.js";
import type { RelationshipEdgeEndpoints } from "../domain/character-relationship-graph.js";
import type { EditedEndpoints } from "../domain/character-relationship-write.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { emptyToNull } from "../domain/character-fields.js";
import {
  buildLineageLockKey,
  buildRelationshipLockKey,
  buildRelationshipPairLockKey,
  canonicalizeRelationshipEndpoints,
  isLineageRelationshipType,
  listLineageRelationshipTypes,
} from "../domain/character-relationship-graph.js";
import { collectRelationshipRuleFindings } from "../domain/character-relationship-rule-findings.js";
import {
  assertRoleSwapHasMeaning,
  buildBookStateData,
  buildEndpointPatch,
  buildUpdateData,
  dedupeBookStates,
  hasRelationshipIdentityChanged,
  resolveDirectionality,
  resolveEditedEndpoints,
  resolvePatchedCustomType,
  resolvePatchedRoleLabels,
} from "../domain/character-relationship-write.js";
import { toRelationshipDetailsView } from "../domain/character-relationship.mapper.js";
import { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import { RelationshipCustomTypesRepository } from "../infrastructure/relationship-custom-types.repository.js";
import { RelationshipRoleSuggestionsRepository } from "../infrastructure/relationship-role-suggestions.repository.js";
import { CharacterAccessAsserter } from "./character-access.asserter.js";
import { RelationshipContextService } from "./relationship-context.service.js";

@Injectable()
export class CharacterRelationshipsService {
  constructor(
    private readonly relationshipsRepository: CharacterRelationshipsRepository,
    private readonly accessAsserter: CharacterAccessAsserter,
    private readonly contextService: RelationshipContextService,
    private readonly transactionRunner: TransactionRunner,
    private readonly customTypesRepository: RelationshipCustomTypesRepository,
    private readonly roleSuggestionsRepository: RelationshipRoleSuggestionsRepository,
  ) {}

  async create({
    input,
    userId,
  }: {
    input: CreateCharacterRelationship;
    userId: string;
  }): Promise<CharacterRelationshipDetailsView> {
    if (input.sourceCharacterId === input.targetCharacterId) {
      throw new BadRequestError("A relationship cannot connect a character to itself", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.selfReference,
      });
    }
    const now = new Date();
    const directionality = resolveDirectionality({
      directionality: input.directionality,
      type: input.type,
    });
    const canonical = canonicalizeRelationshipEndpoints({
      directionality,
      sourceCharacterId: input.sourceCharacterId,
      sourceLabel: emptyToNull(input.sourceLabel),
      targetCharacterId: input.targetCharacterId,
      targetLabel: emptyToNull(input.targetLabel),
    });
    const customType = input.type === "custom" ? emptyToNull(input.customType) : null;
    const bookStates = dedupeBookStates(input.initialBookStates);
    for (const state of bookStates) {
      await this.accessAsserter.assertBookOwned({
        bookId: state.bookId,
        notFoundCode: CHARACTER_RELATIONSHIP_ERROR_CODES.bookNotFound,
        userId,
      });
    }

    const row = await this.transactionRunner.run(async (tx) => {
      await this.accessAsserter.guardAgainstMerge({ userId }, tx);
      await this.assertCharactersOwned({
        characterIds: [canonical.sourceCharacterId, canonical.targetCharacterId],
        tx,
        userId,
      });
      await this.accessAsserter.assertCharactersLinkedToBooks(
        {
          bookIds: bookStates.map((state) => state.bookId),
          characterIds: [canonical.sourceCharacterId, canonical.targetCharacterId],
          invalidCode: CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid,
        },
        tx,
      );
      const identity: RelationshipIdentity = {
        directionality,
        normalizedCustomType: customType === null ? null : normalizeName(customType),
        sourceCharacterId: canonical.sourceCharacterId,
        targetCharacterId: canonical.targetCharacterId,
        type: input.type,
      };
      await this.lockRelationshipPair({
        firstCharacterId: canonical.sourceCharacterId,
        locksLineage: isLineageRelationshipType(input.type),
        secondCharacterId: canonical.targetCharacterId,
        tx,
        userId,
      });
      await this.lockRelationshipIdentity({ identity, tx, userId });
      await this.assertNoDuplicate({ identity, tx, userId });
      await this.assertRelationshipRules({
        candidate: {
          sourceCharacterId: canonical.sourceCharacterId,
          targetCharacterId: canonical.targetCharacterId,
          type: input.type,
        },
        confirmWarnings: input.confirmWarnings,
        tx,
        userId,
      });

      const relationship = await this.relationshipsRepository.createRelationship(
        {
          category: input.category,
          customType,
          directionality,
          isCanonical: input.isCanonical,
          sourceCharacterId: canonical.sourceCharacterId,
          sourceLabel: canonical.sourceLabel,
          targetCharacterId: canonical.targetCharacterId,
          targetLabel: canonical.targetLabel,
          type: input.type,
          userId,
        },
        tx,
      );
      await this.relationshipsRepository.createBookStates(
        bookStates.map((state) => ({
          ...buildBookStateData(state),
          bookId: state.bookId,
          relationshipId: relationship.id,
        })),
        tx,
      );
      if (customType !== null) {
        await this.recordCustomTypeUse({ directionality, name: customType, now, tx, userId });
      }
      return this.contextService.loadDetails({ relationshipId: relationship.id, userId }, tx);
    });

    return toRelationshipDetailsView({
      bookStates: row.bookStates,
      relationship: row,
    });
  }

  async remove({
    relationshipId,
    userId,
  }: {
    relationshipId: string;
    userId: string;
  }): Promise<CharacterRelationshipDeletionResultView> {
    return this.transactionRunner.run(async (tx) => {
      await this.accessAsserter.guardAgainstMerge({ userId }, tx);
      await this.loadOwnedRelationship({ relationshipId, tx, userId });
      const bookStateCount = await this.relationshipsRepository.countBookStates(
        { relationshipId },
        tx,
      );
      await this.relationshipsRepository.deleteOwnedRelationship({ relationshipId, userId }, tx);
      return { bookStateCount, id: relationshipId };
    });
  }

  async update({
    input,
    relationshipId,
    userId,
  }: {
    input: UpdateCharacterRelationship;
    relationshipId: string;
    userId: string;
  }): Promise<CharacterRelationshipDetailsView> {
    const now = new Date();
    const row = await this.transactionRunner.run(async (tx) => {
      await this.accessAsserter.guardAgainstMerge({ userId }, tx);
      const existing = await this.loadRelationshipForUpdate({ input, relationshipId, tx, userId });
      const { data, effectiveCustomType, effectiveDirectionality, effectiveType } = buildUpdateData(
        { existing, input },
      );

      const endpoints = resolveEditedEndpoints({ existing, input });
      const canonical = canonicalizeRelationshipEndpoints({
        directionality: effectiveDirectionality,
        ...endpoints.requested,
      });
      const identity: RelationshipIdentity = {
        directionality: effectiveDirectionality,
        normalizedCustomType:
          effectiveCustomType === null ? null : normalizeName(effectiveCustomType),
        sourceCharacterId: canonical.sourceCharacterId,
        targetCharacterId: canonical.targetCharacterId,
        type: effectiveType,
      };

      const identityChanged = hasRelationshipIdentityChanged({ next: identity, stored: existing });
      assertRoleSwapHasMeaning({
        directionality: effectiveDirectionality,
        existing,
        identityChanged,
        input,
      });

      if (identityChanged) {
        await this.lockRelationshipIdentity({ identity, tx, userId });
        await this.assertNoDuplicate({
          excludeRelationshipId: relationshipId,
          identity,
          tx,
          userId,
        });
        await this.assertRelationshipRules({
          candidate: {
            sourceCharacterId: canonical.sourceCharacterId,
            targetCharacterId: canonical.targetCharacterId,
            type: effectiveType,
          },
          confirmWarnings: input.confirmWarnings,
          excludeRelationshipId: relationshipId,
          tx,
          userId,
        });
      }

      await this.relationshipsRepository.updateRelationship(
        {
          data: { ...data, ...buildEndpointPatch({ canonical, existing, identityChanged, input }) },
          relationshipId,
          userId,
        },
        tx,
      );
      await this.recordPatchDictionaryUsage({
        effectiveCustomType,
        effectiveDirectionality,
        effectiveType,
        existing,
        input,
        now,
        storedRoles: endpoints.stored,
        tx,
        userId,
      });
      return this.contextService.loadDetails({ relationshipId, userId }, tx);
    });

    return toRelationshipDetailsView({
      bookStates: row.bookStates,
      relationship: row,
    });
  }

  private assertCharactersOwned({
    characterIds,
    tx,
    userId,
  }: {
    characterIds: string[];
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    return this.accessAsserter.assertCharactersOwned(
      {
        characterIds,
        notFoundCode: CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound,
        userId,
      },
      tx,
    );
  }

  private async assertNoDuplicate({
    excludeRelationshipId,
    identity,
    tx,
    userId,
  }: {
    excludeRelationshipId?: string;
    identity: RelationshipIdentity;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    const candidates = await this.relationshipsRepository.findDuplicateCandidates(
      {
        firstCharacterId: identity.sourceCharacterId,
        secondCharacterId: identity.targetCharacterId,
        types: duplicateCandidateTypes(identity.type),
        userId,
      },
      tx,
    );
    const hasDuplicate = candidates.some(
      (candidate) =>
        candidate.id !== excludeRelationshipId && isDuplicateRelationship({ candidate, identity }),
    );
    if (hasDuplicate) {
      throw new ConflictError("This relationship already exists", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate,
      });
    }
  }

  private async assertRelationshipRules({
    candidate,
    confirmWarnings,
    excludeRelationshipId,
    tx,
    userId,
  }: {
    candidate: RelationshipEdgeEndpoints;
    confirmWarnings: boolean;
    excludeRelationshipId?: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    if (!isCatalogRelationshipType(candidate.type)) {
      return;
    }
    const pairRelationships = await this.relationshipsRepository.findPairRelationships(
      {
        excludeRelationshipId,
        firstCharacterId: candidate.sourceCharacterId,
        secondCharacterId: candidate.targetCharacterId,
        userId,
      },
      tx,
    );
    const lineageEdges = isLineageRelationshipType(candidate.type)
      ? await this.relationshipsRepository.findLineageEdges(
          { excludeRelationshipId, types: listLineageRelationshipTypes(), userId },
          tx,
        )
      : [];
    const findings = collectRelationshipRuleFindings({
      candidate,
      lineageEdges,
      pairRelationships,
    });
    if (findings.length === 0) {
      return;
    }
    const details: RelationshipRuleFindingsDetails = { findings };
    if (findings.some((finding) => finding.severity === "block")) {
      throw new ConflictError("This relationship contradicts another relationship of the pair", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict,
        details,
      });
    }
    if (!confirmWarnings) {
      throw new ConflictError("This relationship needs an explicit confirmation", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
        details,
      });
    }
  }

  private async loadOwnedRelationship({
    relationshipId,
    tx,
    userId,
  }: {
    relationshipId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<CharacterRelationshipModel> {
    const relationship = await this.relationshipsRepository.findOwnedRelationshipBare(
      { relationshipId, userId },
      tx,
    );
    if (relationship === null) {
      throw new NotFoundError("Character relationship not found", {
        code: CHARACTER_RELATIONSHIP_ERROR_CODES.notFound,
      });
    }
    return relationship;
  }

  private async loadRelationshipForUpdate({
    input,
    relationshipId,
    tx,
    userId,
  }: {
    input: UpdateCharacterRelationship;
    relationshipId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<CharacterRelationshipModel> {
    const found = await this.loadOwnedRelationship({ relationshipId, tx, userId });
    const mayChangeIdentity =
      input.type !== undefined ||
      input.customType !== undefined ||
      input.sourceCharacterId !== undefined;
    if (!mayChangeIdentity) {
      return found;
    }
    const mayFlipUnseenType = input.sourceCharacterId !== undefined && input.type === undefined;
    await this.lockRelationshipPair({
      firstCharacterId: found.sourceCharacterId,
      locksLineage:
        mayFlipUnseenType ||
        isLineageRelationshipType(RelationshipTypeSchema.parse(found.type)) ||
        (input.type !== undefined && isLineageRelationshipType(input.type)),
      secondCharacterId: found.targetCharacterId,
      tx,
      userId,
    });
    return this.loadOwnedRelationship({ relationshipId, tx, userId });
  }

  private async lockRelationshipIdentity({
    identity,
    tx,
    userId,
  }: {
    identity: RelationshipIdentity;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    await this.relationshipsRepository.acquireRelationshipLock(
      { key: buildRelationshipLockKey({ ...identity, userId }) },
      tx,
    );
  }

  private async lockRelationshipPair({
    firstCharacterId,
    locksLineage,
    secondCharacterId,
    tx,
    userId,
  }: {
    firstCharacterId: string;
    locksLineage: boolean;
    secondCharacterId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    if (locksLineage) {
      await this.relationshipsRepository.acquireRelationshipLock(
        { key: buildLineageLockKey(userId) },
        tx,
      );
    }
    await this.relationshipsRepository.acquireRelationshipLock(
      { key: buildRelationshipPairLockKey({ firstCharacterId, secondCharacterId, userId }) },
      tx,
    );
  }

  private async recordCustomTypeUse({
    directionality,
    name,
    now,
    tx,
    userId,
  }: {
    directionality: RelationshipDirectionality;
    name: string;
    now: Date;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    const displayName = collapseSpaces(name);
    if (
      displayName.length === 0 ||
      displayName.length > CHARACTER_RELATIONSHIP_CUSTOM_TYPE_LIMITS.nameMax
    ) {
      return;
    }
    await this.customTypesRepository.upsertUsage(
      {
        directionality,
        name: displayName,
        normalizedName: normalizeName(displayName),
        usedAt: now,
        userId,
      },
      tx,
    );
  }

  private async recordPatchDictionaryUsage({
    effectiveCustomType,
    effectiveDirectionality,
    effectiveType,
    existing,
    input,
    now,
    storedRoles,
    tx,
    userId,
  }: {
    effectiveCustomType: Nullable<string>;
    effectiveDirectionality: RelationshipDirectionality;
    effectiveType: RelationshipType;
    existing: CharacterRelationshipModel;
    input: UpdateCharacterRelationship;
    now: Date;
    storedRoles: EditedEndpoints["stored"];
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    const patchedCustomType = resolvePatchedCustomType({
      effectiveCustomType,
      effectiveType,
      existing,
      input,
    });
    if (patchedCustomType !== null) {
      await this.recordCustomTypeUse({
        directionality: effectiveDirectionality,
        name: patchedCustomType,
        now,
        tx,
        userId,
      });
    }
    for (const roleLabel of resolvePatchedRoleLabels({ existing: storedRoles, input })) {
      await this.roleSuggestionsRepository.upsertUsage(
        {
          label: roleLabel.label,
          normalizedLabel: roleLabel.normalizedLabel,
          usedAt: now,
          userId,
        },
        tx,
      );
    }
  }
}
