import type {
  AddBooksToListInput,
  AddBooksToListResult,
  ListBookRestorePosition,
  MoveListBookDirection,
  MoveListBookInput,
  RemoveBooksFromListInput,
  RemoveBooksFromListResult,
  RemovedListMembership,
  ReturnBooksToListInput,
  ReturnBooksToListResult,
  UnchangedListMembership,
} from "@app/shared";

import { Injectable } from "@nestjs/common";
import { addHours } from "date-fns";

import type { Prisma } from "../../../generated/prisma/client.js";
import type {
  ListMembership,
  ReturnMarkerWrite,
} from "../infrastructure/list-membership.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, NotFoundError } from "../../../core/exceptions/errors.js";
import { isForeignKeyConstraintError } from "../../../core/prisma-errors.js";
import { ListsService } from "../../lists/index.js";
import { buildRestoredListOrder } from "../domain/list-restore-order.js";
import {
  hashReturnToken,
  issueReturnToken,
  LIST_RETURN_MARKER,
} from "../domain/list-return-marker.js";
import { classifyReturnItems } from "../domain/list-return-plan.js";
import {
  LIST_LIMITS,
  ListMembershipRepository,
} from "../infrastructure/list-membership.repository.js";

const BOOK_NOT_IN_LIST_MESSAGE = "Book is not in this list";
const LIST_NOT_FOUND_MESSAGE = "List not found";
const ALREADY_AT_TOP_MESSAGE = "Book is already at the top";
const ALREADY_AT_BOTTOM_MESSAGE = "Book is already at the bottom";
const LIST_TOO_LARGE_TO_REORDER_MESSAGE = `A list with more than ${LIST_LIMITS.reorderMax} books cannot be reordered`;

type AddBooksInput = {
  input: AddBooksToListInput;
  listId: string;
  userId: string;
};

type AppendInOrderInput = {
  bookIds: string[];
  listId: string;
  tx: Prisma.TransactionClient;
};

type InsertBooksInput = AppendInOrderInput & {
  restorePositions: ListBookRestorePosition[];
};

type MoveBookInput = {
  bookId: string;
  input: MoveListBookInput;
  listId: string;
  userId: string;
};

type MoveByStepInput = {
  bookId: string;
  direction: MoveListBookDirection;
  listId: string;
  now: Date;
  userId: string;
};

type MoveToIndexInput = {
  bookId: string;
  listId: string;
  now: Date;
  targetPosition: number;
  userId: string;
};

type RemoveBookInput = {
  bookId: string;
  listId: string;
  userId: string;
};

type RemoveBooksInput = {
  input: RemoveBooksFromListInput;
  listId: string;
  userId: string;
};

type RemoveMembershipsInput = {
  bookIds: string[];
  listId: string;
  now: Date;
  tx: Prisma.TransactionClient;
  userId: string;
};

type ReturnBooksInput = {
  input: ReturnBooksToListInput;
  listId: string;
  userId: string;
};

type ReturnCandidatesInput = {
  candidates: ListBookRestorePosition[];
  listId: string;
  tx: Prisma.TransactionClient;
};

@Injectable()
export class ListMembershipService {
  constructor(
    private readonly listsService: ListsService,
    private readonly membershipRepository: ListMembershipRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async addBooks({ input, listId, userId }: AddBooksInput): Promise<AddBooksToListResult> {
    await this.listsService.assertOwned({ listId, userId });
    const now = new Date();

    return this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });

      const ownedIds = new Set(
        await this.membershipRepository.findOwnedBookIds(tx, { bookIds: input.bookIds, userId }),
      );
      const orderedOwnedIds = dedupeInOrder(input.bookIds.filter((bookId) => ownedIds.has(bookId)));

      const before = await this.membershipRepository.countItems(tx, { listId });
      try {
        await this.insertBooks({
          bookIds: orderedOwnedIds,
          listId,
          restorePositions: input.positions ?? [],
          tx,
        });
      } catch (error) {
        if (isForeignKeyConstraintError(error)) {
          throw new NotFoundError(LIST_NOT_FOUND_MESSAGE);
        }
        throw error;
      }
      const bookCount = await this.membershipRepository.countItems(tx, { listId });
      const added = bookCount - before;

      if (added > 0) {
        await this.membershipRepository.touchList(tx, { listId, now, userId });
      }

      return { added, bookCount };
    });
  }

  async moveBook({ bookId, input, listId, userId }: MoveBookInput): Promise<void> {
    await this.listsService.assertOwned({ listId, userId });
    const now = new Date();

    if (input.kind === "step") {
      await this.moveByStep({ bookId, direction: input.direction, listId, now, userId });
      return;
    }

    await this.moveToIndex({ bookId, listId, now, targetPosition: input.position, userId });
  }

  async removeBook({ bookId, listId, userId }: RemoveBookInput): Promise<void> {
    await this.listsService.assertOwned({ listId, userId });
    const now = new Date();

    const result = await this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });
      return this.removeMemberships({ bookIds: [bookId], listId, now, tx, userId });
    });
    if (result.removed === 0) {
      throw new NotFoundError(BOOK_NOT_IN_LIST_MESSAGE);
    }
  }

  async removeBooks({
    input,
    listId,
    userId,
  }: RemoveBooksInput): Promise<RemoveBooksFromListResult> {
    await this.listsService.assertOwned({ listId, userId });
    const now = new Date();
    const bookIds = dedupeInOrder(input.bookIds);

    return this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });
      return this.removeMemberships({ bookIds, listId, now, tx, userId });
    });
  }

  async returnBooks({ input, listId, userId }: ReturnBooksInput): Promise<ReturnBooksToListResult> {
    await this.listsService.assertOwned({ listId, userId });
    const now = new Date();
    const items = input.items.map((item) => ({
      bookId: item.bookId,
      tokenHash: hashReturnToken(item.returnToken),
    }));
    const bookIds = items.map((item) => item.bookId);

    return this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });

      const ownedBookIds = await this.membershipRepository.findOwnedBookIds(tx, {
        bookIds,
        userId,
      });
      const memberBookIds = await this.membershipRepository.findMemberBookIds(tx, {
        bookIds,
        listId,
      });
      const markers = await this.membershipRepository.findReturnMarkers(tx, { bookIds, listId });
      const plan = classifyReturnItems({
        items,
        markerByBookId: new Map(markers.map((marker) => [marker.bookId, marker])),
        memberBookIds: new Set(memberBookIds),
        now,
        ownedBookIds: new Set(ownedBookIds),
      });

      const returned = await this.returnCandidates({
        candidates: plan.candidates,
        listId,
        tx,
      });
      const expiredBookIds = plan.rejected
        .filter((rejection) => rejection.reason === "expired")
        .map((rejection) => rejection.bookId);
      await this.membershipRepository.deleteReturnMarkers(tx, {
        bookIds: [
          ...returned.map((membership) => membership.bookId),
          ...plan.alreadyPresentBookIds,
          ...expiredBookIds,
        ],
        listId,
      });
      if (returned.length > 0) {
        await this.membershipRepository.touchList(tx, { listId, now, userId });
      }

      return {
        alreadyPresent: plan.alreadyPresentBookIds.map((bookId) => ({ bookId })),
        bookCount: await this.membershipRepository.countItems(tx, { listId }),
        rejected: plan.rejected,
        returned,
      };
    });
  }

  private async appendInOrder({ bookIds, listId, tx }: AppendInOrderInput): Promise<void> {
    for (const bookId of bookIds) {
      await this.membershipRepository.append(tx, { bookId, listId });
    }
  }

  private async insertBooks({
    bookIds,
    listId,
    restorePositions,
    tx,
  }: InsertBooksInput): Promise<void> {
    if (restorePositions.length === 0) {
      await this.appendInOrder({ bookIds, listId, tx });
      return;
    }

    const memberships = await this.membershipRepository.findActiveMemberships(tx, { listId });
    if (memberships.length > LIST_LIMITS.reorderMax) {
      await this.appendInOrder({ bookIds, listId, tx });
      return;
    }

    const currentBookIds = memberships.map((membership) => membership.bookId);
    const memberIds = new Set(currentBookIds);
    const addedBookIds = bookIds.filter((bookId) => !memberIds.has(bookId));
    if (addedBookIds.length === 0) {
      return;
    }

    await this.membershipRepository.appendMany(tx, { bookIds: addedBookIds, listId });
    const order = buildRestoredListOrder({ addedBookIds, currentBookIds, restorePositions });
    await this.membershipRepository.applyPositions(tx, {
      listId,
      positions: order.map((bookId, index) => ({ bookId, position: index + 1 })),
    });
  }

  private async lockActiveList({
    listId,
    tx,
    userId,
  }: {
    listId: string;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<void> {
    await this.membershipRepository.acquireListLock(tx, { listId });
    const activeListId = await this.membershipRepository.findOwnedActiveListId(tx, {
      listId,
      userId,
    });
    if (activeListId === null) {
      throw new NotFoundError(LIST_NOT_FOUND_MESSAGE);
    }
  }

  private async moveByStep({
    bookId,
    direction,
    listId,
    now,
    userId,
  }: MoveByStepInput): Promise<void> {
    await this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });

      const membership = await this.membershipRepository.findMembership(tx, { bookId, listId });
      if (membership === null) {
        throw new NotFoundError(BOOK_NOT_IN_LIST_MESSAGE);
      }

      const neighbor = await this.membershipRepository.findNeighbor(tx, {
        direction,
        listId,
        position: membership.position,
      });
      if (neighbor === null) {
        throw new BadRequestError(
          direction === "up" ? ALREADY_AT_TOP_MESSAGE : ALREADY_AT_BOTTOM_MESSAGE,
        );
      }

      await this.membershipRepository.setPosition(tx, {
        bookId: membership.bookId,
        listId,
        position: neighbor.position,
      });
      await this.membershipRepository.setPosition(tx, {
        bookId: neighbor.bookId,
        listId,
        position: membership.position,
      });

      await this.membershipRepository.touchList(tx, { listId, now, userId });
    });
  }

  private async moveToIndex({
    bookId,
    listId,
    now,
    targetPosition,
    userId,
  }: MoveToIndexInput): Promise<void> {
    await this.transactionRunner.run(async (tx) => {
      await this.lockActiveList({ listId, tx, userId });

      const memberships = await this.membershipRepository.findActiveMemberships(tx, { listId });
      if (memberships.length > LIST_LIMITS.reorderMax) {
        throw new BadRequestError(LIST_TOO_LARGE_TO_REORDER_MESSAGE);
      }

      const moved = memberships.find((membership) => membership.bookId === bookId);
      if (moved === undefined) {
        throw new NotFoundError(BOOK_NOT_IN_LIST_MESSAGE);
      }

      const others = memberships.filter((membership) => membership.bookId !== bookId);
      const maxIndex = others.length;
      const targetIndex = Math.min(Math.max(targetPosition - 1, 0), maxIndex);
      const reordered = [...others.slice(0, targetIndex), moved, ...others.slice(targetIndex)];

      await this.membershipRepository.applyPositions(tx, {
        listId,
        positions: reordered.map((membership, index) => ({
          bookId: membership.bookId,
          position: index + 1,
        })),
      });

      await this.membershipRepository.touchList(tx, { listId, now, userId });
    });
  }

  private async removeMemberships({
    bookIds,
    listId,
    now,
    tx,
    userId,
  }: RemoveMembershipsInput): Promise<RemoveBooksFromListResult> {
    const ownedBookIds = new Set(
      await this.membershipRepository.findOwnedBookIds(tx, { bookIds, userId }),
    );
    const removedMemberships = await this.membershipRepository.deleteActiveMemberships(tx, {
      bookIds: bookIds.filter((bookId) => ownedBookIds.has(bookId)),
      listId,
    });
    const positionByBookId = new Map(
      removedMemberships.map((membership) => [membership.bookId, membership.position]),
    );

    const removedItems: RemovedListMembership[] = [];
    const unchanged: UnchangedListMembership[] = [];
    const markers: ReturnMarkerWrite[] = [];
    for (const bookId of bookIds) {
      const position = positionByBookId.get(bookId);
      if (position === undefined) {
        unchanged.push({
          bookId,
          reason: ownedBookIds.has(bookId) ? "already_absent" : "unavailable",
        });
        continue;
      }
      const { returnToken, tokenHash } = issueReturnToken();
      removedItems.push({ bookId, position, returnToken });
      markers.push({ bookId, position, tokenHash });
    }

    if (removedItems.length > 0) {
      await this.membershipRepository.resequence(tx, { listId });
      await this.membershipRepository.touchList(tx, { listId, now, userId });
      await this.membershipRepository.upsertReturnMarkers(tx, {
        expiresAt: addHours(now, LIST_RETURN_MARKER.ttlHours),
        listId,
        markers,
        now,
      });
    }

    return {
      bookCount: await this.membershipRepository.countItems(tx, { listId }),
      removed: removedItems.length,
      removedItems,
      unchanged,
    };
  }

  private async returnCandidates({
    candidates,
    listId,
    tx,
  }: ReturnCandidatesInput): Promise<ListMembership[]> {
    if (candidates.length === 0) {
      return [];
    }

    const addedBookIds = candidates.map((candidate) => candidate.bookId);
    const memberships = await this.membershipRepository.findActiveMemberships(tx, { listId });
    if (memberships.length > LIST_LIMITS.reorderMax) {
      const activeCountBefore = await this.membershipRepository.countItems(tx, { listId });
      const appendedBookIds = await this.membershipRepository.appendMany(tx, {
        bookIds: addedBookIds,
        listId,
      });
      return appendedBookIds.map((bookId, index) => ({
        bookId,
        position: activeCountBefore + index + 1,
      }));
    }

    await this.membershipRepository.appendMany(tx, { bookIds: addedBookIds, listId });
    const order = buildRestoredListOrder({
      addedBookIds,
      currentBookIds: memberships.map((membership) => membership.bookId),
      restorePositions: candidates,
    });
    await this.membershipRepository.applyPositions(tx, {
      listId,
      positions: order.map((bookId, index) => ({ bookId, position: index + 1 })),
    });

    const positionByBookId = new Map(order.map((bookId, index) => [bookId, index + 1]));
    return addedBookIds.flatMap((bookId) => {
      const position = positionByBookId.get(bookId);
      return position === undefined ? [] : [{ bookId, position }];
    });
  }
}

function dedupeInOrder(bookIds: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const bookId of bookIds) {
    if (seen.has(bookId)) {
      continue;
    }
    seen.add(bookId);
    result.push(bookId);
  }
  return result;
}
