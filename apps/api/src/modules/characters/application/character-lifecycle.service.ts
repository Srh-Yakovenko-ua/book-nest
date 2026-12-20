import type {
  CharacterDeletionPreview,
  CharacterDeletionResult,
  CharacterDetailsView,
} from "@app/shared";
import type { Queue } from "bullmq";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { createLogger } from "../../../core/logger.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION, type TrashStamp } from "../../../core/trash-retention.js";
import { MediaService } from "../../media/index.js";
import {
  CHARACTER_PURGE_JOB,
  CHARACTER_PURGE_QUEUE_NAME,
  type CharacterPurgeJob,
  collectMediaIds,
} from "../domain/character-purge.js";
import { CharactersRepository } from "../infrastructure/characters.repository.js";
import { CharacterDetailsAssembler } from "./character-details.assembler.js";
import { CharacterImpactAssessor } from "./character-impact.assessor.js";

const log = createLogger("characters");

@Injectable()
export class CharacterLifecycleService {
  constructor(
    private readonly charactersRepository: CharactersRepository,
    private readonly mediaService: MediaService,
    private readonly detailsAssembler: CharacterDetailsAssembler,
    private readonly impactAssessor: CharacterImpactAssessor,
    private readonly transactionRunner: TransactionRunner,
    @InjectQueue(CHARACTER_PURGE_QUEUE_NAME)
    private readonly purgeQueue: Queue<CharacterPurgeJob>,
  ) {}

  async deletionPreview({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<CharacterDeletionPreview> {
    const owned = await this.charactersRepository.findOwnedCharacterBare({ characterId, userId });
    if (owned === null) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    return this.impactAssessor.assessDeletion({ characterId, userId });
  }

  async purge({ characterId, userId }: CharacterPurgeJob): Promise<void> {
    const character = await this.charactersRepository.findForPurge({ characterId, userId });
    if (character === null || character.deletedAt === null) {
      return;
    }

    const mediaIds = collectMediaIds(character);
    const purged = await this.charactersRepository.hardDeleteIfTrashed({
      characterId,
      now: new Date(),
      userId,
    });
    if (purged === 0) {
      return;
    }

    for (const mediaId of mediaIds) {
      try {
        await this.mediaService.deleteIfUnreferenced({ id: mediaId, userId });
      } catch (error) {
        log.warn({ err: error, mediaId }, "failed to clean up orphaned character media");
      }
    }
  }

  async restore({
    characterId,
    expectedDeletedAt,
    userId,
  }: {
    characterId: string;
    expectedDeletedAt?: string;
    userId: string;
  }): Promise<CharacterDetailsView> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    const restored = await this.charactersRepository.restore({
      characterId,
      expectedDeletedAt: generation,
      userId,
    });
    if (restored === 0) {
      throw await this.restoreMissError({ characterId, generation, userId });
    }
    await this.cancelPurge(characterId);
    return this.detailsAssembler.loadFullCharacterDetails({ characterId, userId });
  }

  async softDelete({
    characterId,
    expectedImpact,
    userId,
  }: {
    characterId: string;
    expectedImpact?: string;
    userId: string;
  }): Promise<CharacterDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    if (expectedImpact === undefined) {
      await this.softDeleteUnchecked({ characterId, stamp, userId });
    } else {
      await this.softDeleteConsented({ characterId, expectedImpact, stamp, userId });
    }
    await this.enqueuePurge({ characterId, userId });
    return {
      characterId,
      deletedAt: stamp.deletedAt.toISOString(),
      purgeAt: stamp.purgeAt.toISOString(),
    };
  }

  private async cancelPurge(characterId: string): Promise<void> {
    try {
      await this.purgeQueue.remove(characterId);
    } catch (error) {
      log.warn({ characterId, err: error }, "failed to cancel character purge job");
    }
  }

  private async enqueuePurge({ characterId, userId }: CharacterPurgeJob): Promise<void> {
    try {
      await this.purgeQueue.remove(characterId);
      await this.purgeQueue.add(
        CHARACTER_PURGE_JOB,
        { characterId, userId },
        { delay: TRASH_RETENTION.purgeDelayMs, jobId: characterId },
      );
    } catch (error) {
      log.warn({ characterId, err: error }, "failed to enqueue character purge job");
    }
  }

  private async restoreMissError({
    characterId,
    generation,
    userId,
  }: {
    characterId: string;
    generation: Date | undefined;
    userId: string;
  }): Promise<HttpError> {
    if (generation === undefined) {
      return new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
    const row = await this.charactersRepository.findDeletionState({ characterId, userId });
    return toRestoreMissError({
      expectedDeletedAt: generation,
      state: row === null ? null : { deletedAt: row.deletedAt, isParentActive: true },
    });
  }

  private async softDeleteConsented({
    characterId,
    expectedImpact,
    stamp,
    userId,
  }: {
    characterId: string;
    expectedImpact: string;
    stamp: TrashStamp;
    userId: string;
  }): Promise<void> {
    await this.transactionRunner.run(async (tx) => {
      const locked = await this.charactersRepository.lockActiveOwnedForDeletion(
        { characterId, userId },
        tx,
      );
      if (!locked) {
        throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
      }
      const preview = await this.impactAssessor.assessDeletion({ characterId, userId }, tx);
      if (preview.expectedImpact !== expectedImpact) {
        throw new ConflictError("The character deletion impact changed", {
          code: CHARACTER_ERROR_CODES.impactChanged,
          details: { preview },
        });
      }
      await this.charactersRepository.softDelete({ characterId, stamp, userId }, tx);
    });
  }

  private async softDeleteUnchecked({
    characterId,
    stamp,
    userId,
  }: {
    characterId: string;
    stamp: TrashStamp;
    userId: string;
  }): Promise<void> {
    const affected = await this.charactersRepository.softDelete({ characterId, stamp, userId });
    if (affected === 0) {
      throw new NotFoundError("Character not found", { code: CHARACTER_ERROR_CODES.notFound });
    }
  }
}
