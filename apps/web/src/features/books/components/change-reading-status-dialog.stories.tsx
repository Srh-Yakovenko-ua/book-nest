import type { BookView } from "@app/shared";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import type { ReadingFormIntent } from "../model/book-reading-action";

import { makeBookView } from "./book-details.fixtures";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";

function Harness({ book, intent }: { book: BookView; intent?: ReadingFormIntent }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <ChangeReadingStatusDialog book={book} intent={intent} onOpenChange={setOpen} open={open} />
      <p data-testid="open-state">{open ? "open" : "closed"}</p>
    </>
  );
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mockFetch(status: number, body: unknown) {
  globalThis.fetch = (() => Promise.resolve(jsonResponse(status, body))) as typeof fetch;
}

function readingBook(overrides: Partial<BookView> = {}): BookView {
  return makeBookView({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-status0000001",
    pagesCount: 540,
    readingProgress: {
      abandonedAt: null,
      currentPage: 220,
      finishedAt: null,
      impression: null,
      lastProgressUpdateAt: "2026-01-25",
      note: null,
      pausedAt: null,
      rating: null,
      startedAt: "2026-01-20",
    },
    readingStatus: "reading",
    ...overrides,
  });
}

const meta = {
  args: { book: readingBook(), onOpenChange: () => {}, open: true },
  component: ChangeReadingStatusDialog,
  parameters: { layout: "fullscreen" },
  tags: ["ai-generated"],
  title: "Books/ChangeReadingStatusDialog",
} satisfies Meta<typeof ChangeReadingStatusDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DisabledWhenUnchanged: Story = {
  play: async () => {
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("heading", { name: "Змінити статус читання" })).toBeVisible(),
    );
    await expect(body.getByRole("radio", { name: "Читаю" })).toBeChecked();
    await expect(body.getByRole("button", { name: "Зберегти зміни" })).toBeDisabled();
  },
  render: () => <Harness book={readingBook()} />,
};

export const SelectPausedRevealsNote: Story = {
  play: async () => {
    const body = within(document.body);
    await userEvent.click(body.getByRole("radio", { name: "Призупинено" }));
    await waitFor(() => expect(body.getByRole("textbox", { name: "Нотатка" })).toBeVisible());
    await expect(body.getByRole("button", { name: "Зберегти зміни" })).toBeEnabled();
  },
  render: () => <Harness book={readingBook()} />,
};

export const NotStartedRevealsReset: Story = {
  play: async () => {
    const body = within(document.body);
    await userEvent.click(body.getByRole("radio", { name: "Не почато" }));
    const cleared = await body.findByRole("list", { name: "Буде очищено:" });
    await expect(within(cleared).getByText("Дата початку")).toBeVisible();
    await expect(body.getByText("Поточна сторінка — 220")).toBeVisible();
    await expect(body.getByRole("checkbox", { name: "Скинути поточну сторінку" })).toBeVisible();
  },
  render: () => <Harness book={readingBook()} />,
};

export const StartIntentNeedsNoStatusChoice: Story = {
  play: async () => {
    const body = within(document.body);
    await waitFor(() => expect(body.getByRole("heading", { name: "Почати читати" })).toBeVisible());
    await expect(body.queryByRole("radiogroup", { name: "Статус читання" })).toBeNull();
    await expect(body.getByRole("button", { name: "Почати читати" })).toBeEnabled();
  },
  render: () => (
    <Harness
      book={readingBook({ readingProgress: null, readingStatus: "not_started" })}
      intent="start"
    />
  ),
};

export const ResumeAwaitsMode: Story = {
  play: async () => {
    const body = within(document.body);
    const modes = await body.findByRole("radiogroup", { name: "Як продовжити?" });
    await expect(within(modes).getByRole("radio", { name: "Читаю" })).not.toBeChecked();
    await expect(within(modes).getByRole("radio", { name: "Перечитую" })).not.toBeChecked();
    await expect(body.getByRole("button", { name: "Продовжити" })).toBeDisabled();
    await userEvent.click(within(modes).getByRole("radio", { name: "Читаю" }));
    await expect(body.getByRole("button", { name: "Продовжити" })).toBeEnabled();
  },
  render: () => (
    <Harness
      book={readingBook({
        readingProgress: {
          abandonedAt: null,
          currentPage: 120,
          finishedAt: null,
          impression: null,
          lastProgressUpdateAt: "2026-02-01",
          note: null,
          pausedAt: "2026-02-01",
          rating: null,
          startedAt: "2026-01-20",
        },
        readingStatus: "paused",
      })}
      intent="resume"
    />
  ),
};

export const SubmitSuccessCloses: Story = {
  play: async () => {
    mockFetch(200, readingBook({ readingStatus: "paused" }));
    const body = within(document.body);
    await userEvent.click(body.getByRole("radio", { name: "Призупинено" }));
    await userEvent.click(body.getByRole("button", { name: "Зберегти зміни" }));
    await waitFor(() => expect(body.getByTestId("open-state")).toHaveTextContent("closed"));
  },
  render: () => <Harness book={readingBook()} />,
};
