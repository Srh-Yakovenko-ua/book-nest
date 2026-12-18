"use client";

import type { BookView } from "@app/shared";

import { canAddToQueue, canRemoveFromQueue } from "../model/book-reading-action";
import { QuickInfoCard, StatusesCard } from "./book-details-key-facts";
import { BookListsBlock } from "./book-lists-block";
import { DeliveryBlock } from "./delivery-block";
import { OwnershipBlock } from "./ownership-block";
import { ReadingQueueBlock } from "./reading-queue-block";

type BookDetailsSidebarProps = {
  book: BookView;
};

export function BookDetailsSidebar({ book }: BookDetailsSidebarProps) {
  return (
    <aside className="details-sidebar-leaf flex flex-col gap-6">
      <QuickInfoCard book={book} className="hidden lg:flex" />

      <OwnershipBlock book={book} />

      <StatusesCard book={book} className="hidden lg:flex" />

      {canAddToQueue({ queued: book.isInReadingQueue, status: book.readingStatus }) ||
      canRemoveFromQueue({ queued: book.isInReadingQueue }) ? (
        <ReadingQueueBlock book={book} />
      ) : null}

      <BookListsBlock book={book} />

      <DeliveryBlock book={book} />
    </aside>
  );
}
