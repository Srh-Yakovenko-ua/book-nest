import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { defaultUserProfileSettings } from "@app/shared";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import { BookReadingStatusDialog } from "./book-reading-status-dialog";

const BOOK_IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000003",
];

function answerFetch(input: RequestInfo | URL): Promise<Response> {
  const body = String(input).includes("/api/books/bulk/status-preview")
    ? { items: BOOK_IDS.map((bookId) => ({ bookId, impacts: ["progress"], status: "ready" })) }
    : defaultUserProfileSettings;
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

async function applyFinished() {
  const body = within(document.body);
  await waitFor(() => expect(body.getByRole("radio", { name: "Завершено" })).toBeVisible());
  await userEvent.click(body.getByRole("radio", { name: "Завершено" }));
  await waitFor(() => expect(body.getByText("Буде змінено: 3 із 3")).toBeVisible());
  await userEvent.click(body.getByRole("button", { name: "Застосувати" }));
}

const meta = {
  args: {
    candidates: { allIds: BOOK_IDS, loadedIds: BOOK_IDS, unit: "books" },
    onClose: fn(),
    onConfirm: fn(async () => true),
  },
  beforeEach: () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = answerFetch;
    return () => {
      globalThis.fetch = originalFetch;
    };
  },
  component: BookReadingStatusDialog,
  tags: ["ai-generated"],
  title: "Books/BookReadingStatusDialog",
} satisfies Meta<typeof BookReadingStatusDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async () => {
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("heading", { name: "Змінити статус читання" })).toBeVisible(),
    );
    await expect(body.getByRole("radio", { name: "Читаю" })).not.toBeChecked();
    await expect(body.getByRole("button", { name: "Застосувати" })).toBeDisabled();
    await expect(body.getByRole("button", { name: "Скасувати" })).toBeVisible();
  },
};

export const ApplySelection: Story = {
  play: async ({ args }) => {
    await applyFinished();
    await waitFor(() =>
      expect(args.onConfirm).toHaveBeenCalledWith(BOOK_IDS, { excluded: [], target: "finished" }),
    );
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
  },
};

export const StaysOpenOnError: Story = {
  args: { onConfirm: fn(async () => false) },
  play: async ({ args }) => {
    const body = within(document.body);
    await applyFinished();
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalled());
    await expect(args.onClose).not.toHaveBeenCalled();
    await expect(body.getByRole("heading", { name: "Змінити статус читання" })).toBeVisible();
  },
};
