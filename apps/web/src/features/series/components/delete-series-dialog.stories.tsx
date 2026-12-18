import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, fn, waitFor, within } from "storybook/test";

import { DeleteSeriesDialog } from "./delete-series-dialog";

const meta = {
  args: {
    booksCount: 5,
    isDeleting: false,
    onCloseAutoFocus: fn(),
    onConfirm: fn(),
    onOpenChange: fn(),
    open: true,
    seriesName: "Хроніки Дюни",
  },
  component: DeleteSeriesDialog,
  parameters: { layout: "fullscreen" },
  tags: ["ai-generated"],
  title: "Series/DeleteSeriesDialog",
} satisfies Meta<typeof DeleteSeriesDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithBooks: Story = {
  play: async () => {
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("heading", { name: "Видалити серію «Хроніки Дюни»?" })).toBeVisible(),
    );
    await expect(
      body.getByText("5 книг залишаться у бібліотеці як окремі, без серії."),
    ).toBeVisible();
    await expect(body.getByText(/Нотатки, прикріплені до серії/)).toBeVisible();
  },
};

export const EmptySeries: Story = {
  args: { booksCount: 0 },
  play: async () => {
    const body = within(document.body);
    await waitFor(() =>
      expect(
        body.getByText(
          "Серію буде видалено з активної колекції. Відновлення через інтерфейс зараз недоступне.",
        ),
      ).toBeVisible(),
    );
    await expect(body.queryByText(/залишаться у бібліотеці/)).toBeNull();
    await expect(body.getByText(/Нотатки, прикріплені до серії/)).toBeVisible();
  },
};
