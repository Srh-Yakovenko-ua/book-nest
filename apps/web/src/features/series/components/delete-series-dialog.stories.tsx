import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, fn, waitFor, within } from "storybook/test";

import { DeleteSeriesDialog } from "./delete-series-dialog";

const meta = {
  args: {
    booksCount: 5,
    onCloseAutoFocus: fn(),
    onConfirm: fn(async () => undefined),
    onOpenChange: fn(),
    open: true,
    phase: { kind: "ready" },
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
      expect(body.getByRole("heading", { name: "Видалити серію?" })).toBeVisible(),
    );
    await expect(body.getByText("5 книг залишаться у бібліотеці.")).toBeVisible();
    await expect(body.getByText(/Нотатки серії будуть недоступні/)).toBeVisible();
  },
};

export const EmptySeries: Story = {
  args: { booksCount: 0 },
  play: async () => {
    const body = within(document.body);
    await waitFor(() =>
      expect(
        body.getByText(
          "Серію «Хроніки Дюни» буде переміщено до кошика, звідки її можна відновити.",
        ),
      ).toBeVisible(),
    );
    await expect(body.queryByText(/залишаться у бібліотеці/)).toBeNull();
    await expect(body.getByText(/втратять прив’язку до серії/)).toBeVisible();
  },
};
