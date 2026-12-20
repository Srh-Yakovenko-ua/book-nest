import type {
  PaginatedTrashedSeries,
  SeriesDeletionResult,
  SeriesDetailsView,
  TrashedSeriesQuery,
} from "@app/shared";

import { TRASH_RESTORE_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import { ConflictError, type HttpError, NotFoundError } from "../../../core/exceptions/errors.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { isUniqueConstraintError } from "../../../core/prisma-errors.js";
import { parseRestoreGeneration, toRestoreMissError } from "../../../core/trash-restore.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { toTrashedSeriesView } from "../domain/trashed-series.mapper.js";
import { SeriesRepository } from "../infrastructure/series.repository.js";
import { SeriesPurgeScheduler } from "./series-purge.scheduler.js";
import { SeriesService } from "./series.service.js";

const SERIES_NOT_FOUND_MESSAGE = "Series not found";
const SERIES_NAME_TAKEN_MESSAGE =
  "A series with this name already exists; rename it before restoring";

@Injectable()
export class SeriesLifecycleService {
  constructor(
    private readonly seriesRepository: SeriesRepository,
    private readonly seriesService: SeriesService,
    private readonly purgeScheduler: SeriesPurgeScheduler,
  ) {}

  async listTrash({
    query,
    userId,
  }: {
    query: TrashedSeriesQuery;
    userId: string;
  }): Promise<PaginatedTrashedSeries> {
    const { skip, take } = pageSlice(query);
    const [rows, totalCount] = await Promise.all([
      this.seriesRepository.listTrashed({ skip, take, userId }),
      this.seriesRepository.countTrashed({ userId }),
    ]);

    return buildPaginator({
      items: rows.map(toTrashedSeriesView),
      pageNumber: query.pageNumber,
      pageSize: query.pageSize,
      totalCount,
    });
  }

  async purge({ seriesId, userId }: { seriesId: string; userId: string }): Promise<void> {
    const series = await this.seriesRepository.findForPurge({ seriesId, userId });
    if (series === null || series.deletedAt === null) {
      return;
    }

    await this.seriesRepository.hardDeleteIfTrashed({
      now: new Date(),
      seriesId,
      userId,
    });
  }

  async restore({
    expectedDeletedAt,
    seriesId,
    userId,
  }: {
    expectedDeletedAt?: string;
    seriesId: string;
    userId: string;
  }): Promise<SeriesDetailsView> {
    const generation = parseRestoreGeneration(expectedDeletedAt);
    const restored = await this.restoreRow({ generation, seriesId, userId });
    if (restored === 0) {
      throw await this.restoreMissError({ generation, seriesId, userId });
    }

    await this.purgeScheduler.cancel(seriesId);
    return this.seriesService.getById(userId, seriesId);
  }

  async softDelete({
    seriesId,
    userId,
  }: {
    seriesId: string;
    userId: string;
  }): Promise<SeriesDeletionResult> {
    const stamp = TRASH_RETENTION.stamp();
    const affected = await this.seriesRepository.softDelete({ seriesId, stamp, userId });
    if (affected === 0) {
      throw new NotFoundError(SERIES_NOT_FOUND_MESSAGE);
    }

    await this.purgeScheduler.schedule({ seriesId, userId });

    return {
      deletedAt: stamp.deletedAt.toISOString(),
      purgeAt: stamp.purgeAt.toISOString(),
      seriesId,
    };
  }

  private async restoreMissError({
    generation,
    seriesId,
    userId,
  }: {
    generation: Date | undefined;
    seriesId: string;
    userId: string;
  }): Promise<HttpError> {
    if (generation === undefined) {
      return new NotFoundError(SERIES_NOT_FOUND_MESSAGE);
    }
    const row = await this.seriesRepository.findDeletionState({ seriesId, userId });
    return toRestoreMissError({
      expectedDeletedAt: generation,
      state: row === null ? null : { deletedAt: row.deletedAt, isParentActive: true },
    });
  }

  private async restoreRow({
    generation,
    seriesId,
    userId,
  }: {
    generation: Date | undefined;
    seriesId: string;
    userId: string;
  }): Promise<number> {
    try {
      return await this.seriesRepository.restore({
        expectedDeletedAt: generation,
        seriesId,
        userId,
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictError(SERIES_NAME_TAKEN_MESSAGE, {
          code: TRASH_RESTORE_ERROR_CODES.nameConflict,
        });
      }
      throw error;
    }
  }
}
