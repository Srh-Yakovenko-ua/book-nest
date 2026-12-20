import type { BookListsView, SetBookListsInput } from "@app/shared";

import { Injectable } from "@nestjs/common";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { NotFoundError } from "../../../core/exceptions/errors.js";
import { isForeignKeyConstraintError } from "../../../core/prisma-errors.js";
import { ListsService } from "../../lists/index.js";
import { BookListsRepository } from "../infrastructure/book-lists.repository.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { ListMembershipRepository } from "../infrastructure/list-membership.repository.js";
import { assertBookOwned } from "./assert-book-owned.js";

const BOOK_NOT_FOUND_MESSAGE = "Book not found";

type BookScopeInput = {
  bookId: string;
  userId: string;
};

type SetListsInput = {
  bookId: string;
  input: SetBookListsInput;
  userId: string;
};

@Injectable()
export class BookListsService {
  constructor(
    private readonly bookListsRepository: BookListsRepository,
    private readonly booksRepository: BooksRepository,
    private readonly listsService: ListsService,
    private readonly membershipRepository: ListMembershipRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async getLists({ bookId, userId }: BookScopeInput): Promise<BookListsView> {
    await this.assertBookOwned({ bookId, userId });
    return this.buildView({ bookId, userId });
  }

  async setLists({ bookId, input, userId }: SetListsInput): Promise<BookListsView> {
    await this.assertBookOwned({ bookId, userId });
    const now = new Date();
    const requestedIds = [...new Set(input.listIds)];

    await this.transactionRunner.run(async (tx) => {
      const newListIds = await this.listsService.resolveListsForBook(
        { input: { newLists: input.newLists }, userId },
        tx,
      );
      const targetIds = [...new Set([...requestedIds, ...newListIds])];
      const targetSet = new Set(targetIds);

      const currentIds = await this.membershipRepository.findMembershipListIds(tx, { bookId });
      const currentSet = new Set(currentIds);

      const activeChangedIds = new Set(
        await this.membershipRepository.lockOwnedActiveLists(tx, {
          listIds: [
            ...targetIds.filter((listId) => !currentSet.has(listId)),
            ...currentIds.filter((listId) => !targetSet.has(listId)),
          ],
          userId,
        }),
      );
      const toAdd = targetIds.filter(
        (listId) => !currentSet.has(listId) && activeChangedIds.has(listId),
      );
      const toRemove = currentIds.filter(
        (listId) => !targetSet.has(listId) && activeChangedIds.has(listId),
      );
      const affectedIds = [...toAdd, ...toRemove].sort();

      try {
        for (const listId of toAdd) {
          await this.membershipRepository.append(tx, { bookId, listId });
        }
      } catch (error) {
        if (isForeignKeyConstraintError(error)) {
          throw new NotFoundError(BOOK_NOT_FOUND_MESSAGE);
        }
        throw error;
      }

      for (const listId of toRemove) {
        const membership = await this.membershipRepository.findMembership(tx, { bookId, listId });
        if (membership === null) {
          continue;
        }
        await this.membershipRepository.deleteMembership(tx, { bookId, listId });
        await this.membershipRepository.shiftUpAfter(tx, { listId, position: membership.position });
      }

      for (const listId of affectedIds) {
        await this.membershipRepository.touchList(tx, { listId, now, userId });
      }
    });

    return this.buildView({ bookId, userId });
  }

  private async assertBookOwned({ bookId, userId }: BookScopeInput): Promise<void> {
    await assertBookOwned({ bookId, booksRepository: this.booksRepository, userId });
  }

  private async buildView({ bookId, userId }: BookScopeInput): Promise<BookListsView> {
    const lists = await this.bookListsRepository.findListsWithMembership({ bookId, userId });
    return {
      lists: lists.map((list) => ({
        bookCount: list._count.items,
        id: list.id,
        isMember: list.items.length > 0,
        name: list.name,
      })),
    };
  }
}
