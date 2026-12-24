import type {
  BulkRestorePreview,
  BulkRestorePreviewInput,
  BulkStatusPreview,
  BulkStatusPreviewInput,
} from "@app/shared";

import { Injectable } from "@nestjs/common";

import { assertNever } from "../../../core/assert-never.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { listRequestedSlots, previewBookRestore } from "../domain/bulk-restore-preview.js";
import { previewOwnershipChange, previewReadingChange } from "../domain/bulk-status-preview.js";
import { BulkBooksRepository } from "../infrastructure/bulk-books.repository.js";

type OwnershipPreviewInput = Extract<BulkStatusPreviewInput, { kind: "ownership" }>;

type ReadingPreviewInput = Extract<BulkStatusPreviewInput, { kind: "reading" }>;

@Injectable()
export class BulkPreviewService {
  constructor(
    private readonly bulkBooksRepository: BulkBooksRepository,
    private readonly userSettingsContextService: UserSettingsContextService,
  ) {}

  async previewRestore({
    input,
    userId,
  }: {
    input: BulkRestorePreviewInput;
    userId: string;
  }): Promise<BulkRestorePreview> {
    const { receipts } = input;
    const snapshots = await this.bulkBooksRepository.findRestoreSnapshots({
      bookIds: receipts.map(({ bookId }) => bookId),
      userId,
    });
    const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
    const occupiedSlots = await this.bulkBooksRepository.findOccupiedSeriesSlots({
      slots: listRequestedSlots({ receipts, snapshotById }),
      userId,
    });

    return {
      items: receipts.map((receipt) =>
        previewBookRestore({
          occupiedSlots,
          receipt,
          snapshot: snapshotById.get(receipt.bookId),
        }),
      ),
    };
  }

  previewStatus({
    input,
    userId,
  }: {
    input: BulkStatusPreviewInput;
    userId: string;
  }): Promise<BulkStatusPreview> {
    switch (input.kind) {
      case "ownership":
        return this.previewOwnership({ input, userId });
      case "reading":
        return this.previewReading({ input, userId });
      default:
        return assertNever(input);
    }
  }

  private async previewOwnership({
    input,
    userId,
  }: {
    input: OwnershipPreviewInput;
    userId: string;
  }): Promise<BulkStatusPreview> {
    const { bookIds, expectedSource, target } = input;
    const now = new Date();
    const snapshots = await this.bulkBooksRepository.findOwnershipSnapshots({ bookIds, userId });
    const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

    return {
      items: bookIds.map((bookId) =>
        previewOwnershipChange({
          bookId,
          expectedSource,
          now,
          snapshot: snapshotById.get(bookId),
          target,
        }),
      ),
    };
  }

  private async previewReading({
    input,
    userId,
  }: {
    input: ReadingPreviewInput;
    userId: string;
  }): Promise<BulkStatusPreview> {
    const { bookIds, target } = input;
    const date = await this.userSettingsContextService.today(userId);
    const snapshots = await this.bulkBooksRepository.findReadingPreviewSnapshots({
      bookIds,
      userId,
    });
    const snapshotById = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));

    return {
      items: bookIds.map((bookId) =>
        previewReadingChange({ bookId, date, snapshot: snapshotById.get(bookId), target }),
      ),
    };
  }
}
