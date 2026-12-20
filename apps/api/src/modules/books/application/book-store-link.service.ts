import type {
  AddedBookStoreLinkView,
  BookStoreLinksView,
  BookStoreLinkView,
  CreateBookStoreLinkInput,
  CreateBookStoreLinkRequest,
  DeletedBookStoreLinkView,
  UpdateBookStoreLinkInput,
} from "@app/shared";

import { MAX_STORE_LINKS_PER_BOOK, STORE_LINK_ERROR_CODES } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookStoreLinkModel } from "../../../generated/prisma/models.js";
import type {
  StoreLinkUpdateData,
  StoreLinkWriteData,
} from "../infrastructure/book-store-link.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { rethrowUniqueConstraintAs } from "../../../core/prisma-errors.js";
import { computeBestOffer } from "../domain/best-offer.js";
import {
  toBookStoreLinkView,
  toDeletedBookStoreLinkView,
} from "../domain/book-store-link.mapper.js";
import { BookStoreLinkRepository } from "../infrastructure/book-store-link.repository.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { assertBookOwned } from "./assert-book-owned.js";

const LINK_NOT_FOUND_MESSAGE = "Store link not found";
const DUPLICATE_URL_MESSAGE = "This book already has a store link with the same URL";
const MAX_LINKS_MESSAGE = "This book has reached the maximum number of store links";
const BOOK_NOT_FOUND_MESSAGE = "Book not found";
const STALE_RETURN_MESSAGE =
  "The book's store links changed after the link was removed, so it cannot be returned";

type AddLinkArgs = { bookId: string; input: CreateBookStoreLinkRequest; userId: string };

type DeleteLinkArgs = { bookId: string; linkId: string; userId: string };

type EditLinkArgs = {
  bookId: string;
  input: UpdateBookStoreLinkInput;
  linkId: string;
  userId: string;
};

type GetBookStoreLinksArgs = { bookId: string; userId: string };

@Injectable()
export class BookStoreLinkService {
  constructor(
    private readonly bookStoreLinkRepository: BookStoreLinkRepository,
    private readonly booksRepository: BooksRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async addLink({ bookId, input, userId }: AddLinkArgs): Promise<AddedBookStoreLinkView> {
    await this.assertBookOwned({ bookId, userId });
    const data = toCreateData(input);

    return this.transactionRunner.run(async (tx): Promise<AddedBookStoreLinkView> => {
      await this.bookStoreLinkRepository.acquireBookStoreLinkLock({ bookId, client: tx });
      const duplicate = await this.bookStoreLinkRepository.findByBookAndUrl({
        bookId,
        client: tx,
        url: data.url,
      });

      if (input.expectedGeneration !== undefined) {
        if (duplicate !== null && isEquivalentLink({ data, link: duplicate })) {
          return { ...toBookStoreLinkView(duplicate), outcome: "already_present" };
        }
        await this.assertGenerationUnchanged({
          bookId,
          client: tx,
          expectedGeneration: input.expectedGeneration,
          userId,
        });
      }

      const linkCount = await this.bookStoreLinkRepository.countByBook({
        bookId,
        client: tx,
        userId,
      });
      if (linkCount >= MAX_STORE_LINKS_PER_BOOK) {
        throw new ConflictError(MAX_LINKS_MESSAGE, {
          code: STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED,
        });
      }
      if (duplicate !== null) {
        throw new ConflictError(DUPLICATE_URL_MESSAGE, {
          code: STORE_LINK_ERROR_CODES.DUPLICATE_URL,
        });
      }

      const created = await this.createLink({ bookId, client: tx, data, userId });
      return { ...toBookStoreLinkView(created), outcome: "created" };
    });
  }

  async deleteLink({ bookId, linkId, userId }: DeleteLinkArgs): Promise<DeletedBookStoreLinkView> {
    const deleted = await this.transactionRunner.run(async (tx) => {
      await this.bookStoreLinkRepository.acquireBookStoreLinkLock({ bookId, client: tx });
      return this.bookStoreLinkRepository.deleteInBook({ bookId, client: tx, id: linkId, userId });
    });
    if (deleted === null) {
      throw new NotFoundError(LINK_NOT_FOUND_MESSAGE, {
        code: STORE_LINK_ERROR_CODES.LINK_NOT_FOUND,
      });
    }

    return toDeletedBookStoreLinkView(deleted);
  }

  async editLink({ bookId, input, linkId, userId }: EditLinkArgs): Promise<BookStoreLinkView> {
    const data = toUpdateData(input);

    const updated = await this.transactionRunner.run(async (tx) => {
      await this.bookStoreLinkRepository.acquireBookStoreLinkLock({ bookId, client: tx });
      const existing = await this.bookStoreLinkRepository.findOwnedById({
        client: tx,
        id: linkId,
        userId,
      });
      if (existing === null || existing.bookId !== bookId) {
        throw new NotFoundError(LINK_NOT_FOUND_MESSAGE, {
          code: STORE_LINK_ERROR_CODES.LINK_NOT_FOUND,
        });
      }

      if (data.url !== undefined && data.url !== existing.url) {
        const duplicate = await this.bookStoreLinkRepository.findByBookAndUrl({
          bookId,
          client: tx,
          url: data.url,
        });
        if (duplicate !== null && duplicate.id !== linkId) {
          throw new ConflictError(DUPLICATE_URL_MESSAGE, {
            code: STORE_LINK_ERROR_CODES.DUPLICATE_URL,
          });
        }
      }

      return this.updateLink({ client: tx, data, id: linkId, userId });
    });

    return toBookStoreLinkView(updated);
  }

  async getBookStoreLinks({ bookId, userId }: GetBookStoreLinksArgs): Promise<BookStoreLinksView> {
    await this.assertBookOwned({ bookId, userId });
    const links = await this.bookStoreLinkRepository.listByBook({ bookId, userId });

    return {
      bestOffer: computeBestOffer({ links }),
      storeLinks: links.map(toBookStoreLinkView),
    };
  }

  private async assertBookOwned({
    bookId,
    userId,
  }: {
    bookId: string;
    userId: string;
  }): Promise<void> {
    await assertBookOwned({
      bookId,
      booksRepository: this.booksRepository,
      notFoundCode: STORE_LINK_ERROR_CODES.BOOK_NOT_FOUND,
      userId,
    });
  }

  private async assertGenerationUnchanged({
    bookId,
    client,
    expectedGeneration,
    userId,
  }: {
    bookId: string;
    client: Prisma.TransactionClient;
    expectedGeneration: number;
    userId: string;
  }): Promise<void> {
    const generation = await this.bookStoreLinkRepository.findStoreLinksGeneration({
      bookId,
      client,
      userId,
    });
    if (generation === null) {
      throw new NotFoundError(BOOK_NOT_FOUND_MESSAGE, {
        code: STORE_LINK_ERROR_CODES.BOOK_NOT_FOUND,
      });
    }
    if (generation !== expectedGeneration) {
      throw new ConflictError(STALE_RETURN_MESSAGE, {
        code: STORE_LINK_ERROR_CODES.RETURN_STALE,
      });
    }
  }

  private async createLink({
    bookId,
    client,
    data,
    userId,
  }: {
    bookId: string;
    client: Prisma.TransactionClient;
    data: StoreLinkWriteData;
    userId: string;
  }): Promise<BookStoreLinkModel> {
    try {
      return await this.bookStoreLinkRepository.create({ bookId, client, data, userId });
    } catch (error) {
      rethrowUniqueConstraintAs({
        error,
        toError: () =>
          new ConflictError(DUPLICATE_URL_MESSAGE, {
            code: STORE_LINK_ERROR_CODES.DUPLICATE_URL,
          }),
      });
    }
  }

  private async updateLink({
    client,
    data,
    id,
    userId,
  }: {
    client: Prisma.TransactionClient;
    data: StoreLinkUpdateData;
    id: string;
    userId: string;
  }): Promise<BookStoreLinkModel> {
    try {
      return await this.bookStoreLinkRepository.update({ client, data, id, userId });
    } catch (error) {
      rethrowUniqueConstraintAs({
        error,
        toError: () =>
          new ConflictError(DUPLICATE_URL_MESSAGE, {
            code: STORE_LINK_ERROR_CODES.DUPLICATE_URL,
          }),
      });
    }
  }
}

function isEquivalentLink({
  data,
  link,
}: {
  data: StoreLinkWriteData;
  link: BookStoreLinkModel;
}): boolean {
  const view = toBookStoreLinkView(link);
  return (
    view.url === data.url &&
    view.storeName === data.storeName &&
    view.currency === data.currency &&
    view.price === data.price
  );
}

function toCreateData(input: CreateBookStoreLinkInput): StoreLinkWriteData {
  return {
    currency: input.currency ?? null,
    price: input.price ?? null,
    storeName: input.storeName,
    url: input.url,
  };
}

function toUpdateData(input: UpdateBookStoreLinkInput): StoreLinkUpdateData {
  const data: StoreLinkUpdateData = {};
  if (input.currency !== undefined) {
    data.currency = input.currency;
  }
  if (input.price !== undefined) {
    data.price = input.price;
  }
  if (input.storeName !== undefined) {
    data.storeName = input.storeName;
  }
  if (input.url !== undefined) {
    data.url = input.url;
  }
  return data;
}
