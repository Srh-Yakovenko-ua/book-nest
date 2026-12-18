import "@testing-library/jest-dom/vitest";

import type { ReadingQueueItemView } from "@app/shared";
import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { LibraryBookLabels } from "../model/library-book";

import { makeBookView } from "./book-details.fixtures";
import { ReadingQueueList } from "./reading-queue-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const item = messages.readingQueue.item;
const intents = messages.books.details.reading.intents;
const priority = messages.books.organization.priority;

const labels: LibraryBookLabels = {
  ageBadge18Plus: "18+",
  borrowedFrom: (name) => `Borrowed from ${name}`,
  formatLabel: (value) => `format:${value}`,
  genreName: (key) => key,
  lentTo: (name) => `Lent to ${name}`,
  ownershipLabel: (value) => `ownership:${value}`,
  pagesText: (value) => `${value} p`,
  progressAriaLabel: (current, total) => `${current}/${total}`,
  progressUnit: "p",
  ratingLabel: (value) => `rating ${value}`,
  seriesPosition: (position, total) => `${position} of ${total}`,
  statusLabel: (value) => `status:${value}`,
};

function articleAt(index: number): HTMLElement {
  const article = screen.getAllByRole("article")[index];
  if (article === undefined) throw new Error(`no queue item at index ${index}`);
  return article;
}

function queueItem(
  position: number,
  overrides: Parameters<typeof makeBookView>[0],
): ReadingQueueItemView {
  return { book: makeBookView(overrides), position };
}

function renderList(items: ReadingQueueItemView[], overrides: Record<string, unknown> = {}) {
  return renderWithProviders(
    <ReadingQueueList
      canMove
      draggable={false}
      filtered={false}
      items={items}
      labels={labels}
      onDragCommit={vi.fn()}
      onMove={vi.fn()}
      onReadingAction={vi.fn()}
      onRemove={vi.fn()}
      onReorderLocal={vi.fn()}
      {...overrides}
    />,
  );
}

function threeItems(): ReadingQueueItemView[] {
  return [
    queueItem(1, {
      authors: [{ id: "a-1", name: "Перший Автор" }],
      id: "book-1",
      readingStatus: "not_started",
      title: "Перша",
    }),
    queueItem(2, {
      authors: [{ id: "a-2", name: "Другий Автор" }],
      id: "book-2",
      readingStatus: "not_started",
      title: "Друга",
    }),
    queueItem(3, {
      authors: [{ id: "a-3", name: "Третій Автор" }],
      id: "book-3",
      readingStatus: "not_started",
      title: "Третя",
    }),
  ];
}

describe("ReadingQueueList", () => {
  it("shows the position, title and author for each queued book", () => {
    renderList(threeItems());

    const first = articleAt(0);
    expect(within(first).getByText("#1")).toBeInTheDocument();
    expect(within(first).getByRole("link", { name: "Перша" })).toBeInTheDocument();
    expect(within(first).getByText("Перший Автор")).toBeInTheDocument();
  });

  it("marks the currently reading book and its ownership status", () => {
    renderList([
      queueItem(1, {
        id: "book-1",
        ownershipStatus: "owned",
        readingStatus: "reading",
        title: "Перша",
      }),
    ]);

    const first = articleAt(0);
    expect(within(first).getByText(item.readingNow)).toBeInTheDocument();
    expect(within(first).getByText("ownership:owned")).toBeInTheDocument();
  });

  it("offers a start reading action on the first item", () => {
    renderList(threeItems());

    const first = articleAt(0);
    expect(within(first).getByRole("button", { name: intents.start })).toBeInTheDocument();
  });

  it("shows the inline start-reading button only for the first item", async () => {
    renderList(threeItems());

    const first = articleAt(0);
    expect(within(first).getByRole("button", { name: intents.start })).toHaveTextContent(
      intents.start,
    );

    const second = articleAt(1);
    expect(within(second).queryByRole("button", { name: intents.start })).not.toBeInTheDocument();
    await userEvent.click(within(second).getByRole("button", { name: /Більше дій/ }));
    expect(await screen.findByRole("menuitem", { name: intents.start })).toBeInTheDocument();
  });

  it("shows the priority reason for a high-priority book", () => {
    renderList([
      queueItem(1, {
        id: "book-1",
        queuePriority: "high",
        queuePriorityReason: "book_club",
        title: "Перша",
      }),
    ]);

    const first = articleAt(0);
    expect(within(first).getByText(priority.high.label)).toBeInTheDocument();
    expect(within(first).getByText(priority.reason.options.bookClub)).toBeInTheDocument();
  });

  it("renders the ownership status with the same tone as the library card", () => {
    renderList([queueItem(1, { id: "book-1", ownershipStatus: "in_transit", title: "Перша" })]);

    const badge = screen.getByText("ownership:in_transit").closest('[data-slot="status-badge"]');
    expect(badge).toHaveAttribute("data-tone", "info");
  });

  it("asks to start reading the chosen item", async () => {
    const onReadingAction = vi.fn();
    const items = threeItems();
    renderList(items, { onReadingAction });

    const second = articleAt(1);
    await userEvent.click(within(second).getByRole("button", { name: /Більше дій/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: intents.start }));

    expect(onReadingAction).toHaveBeenCalledWith(items[1], "start");
  });

  it("offers a progress update instead of a start for a queued book already being read", () => {
    renderList([queueItem(1, { id: "book-1", readingStatus: "reading", title: "Перша" })]);

    const first = articleAt(0);
    expect(within(first).getByRole("button", { name: intents.progress })).toBeInTheDocument();
    expect(within(first).queryByRole("button", { name: intents.start })).not.toBeInTheDocument();
  });

  it("offers to resume a paused queued book", async () => {
    const onReadingAction = vi.fn();
    const items = [queueItem(1, { id: "book-1", readingStatus: "paused", title: "Перша" })];
    renderList(items, { onReadingAction });

    await userEvent.click(within(articleAt(0)).getByRole("button", { name: intents.resume }));

    expect(onReadingAction).toHaveBeenCalledWith(items[0], "resume");
  });

  it("offers no reading action for a finished book left in the queue", () => {
    renderList([queueItem(1, { id: "book-1", readingStatus: "finished", title: "Перша" })]);

    const first = articleAt(0);
    expect(within(first).queryByRole("button", { name: intents.start })).not.toBeInTheDocument();
    expect(within(first).queryByRole("button", { name: intents.reread })).not.toBeInTheDocument();
  });

  it("disables moving the first item up", async () => {
    renderList(threeItems());

    const first = articleAt(0);
    await userEvent.click(within(first).getByRole("button", { name: /Більше дій/ }));

    expect(await screen.findByRole("menuitem", { name: item.moveUp })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: item.moveDown })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("disables moving the last item down", async () => {
    renderList(threeItems());

    const last = articleAt(2);
    await userEvent.click(within(last).getByRole("button", { name: /Більше дій/ }));

    expect(await screen.findByRole("menuitem", { name: item.moveDown })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("moves an item up through the more menu", async () => {
    const onMove = vi.fn();
    const items = threeItems();
    renderList(items, { onMove });

    const second = articleAt(1);
    await userEvent.click(within(second).getByRole("button", { name: /Більше дій/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: item.moveUp }));

    expect(onMove).toHaveBeenCalledWith([items[1], items[0], items[2]]);
  });
});
