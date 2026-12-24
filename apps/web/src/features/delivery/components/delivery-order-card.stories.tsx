import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, waitFor } from "storybook/test";

import { DeliveryOrderCard } from "./delivery-order-card";
import { DeliverySelectionHarness } from "./delivery-selection.fixtures";
import { deliveryOrderCards } from "./delivery.fixtures";

const meta = {
  args: {
    model: deliveryOrderCards.singleBook,
    onCancelBook: () => {},
    onChangeShipmentStatus: () => {},
    onEditBook: () => {},
    onManage: () => {},
    onReceiveShipment: () => {},
    preparingEdit: false,
  },
  component: DeliveryOrderCard,
  decorators: [
    (Story, { args }) => (
      <div className="flex w-full max-w-2xl flex-col items-start gap-4">
        <DeliverySelectionHarness
          shipmentIds={args.model.shipments.flatMap(({ id }) => (id === null ? [] : [id]))}
        >
          <div className="w-full">
            <Story />
          </div>
        </DeliverySelectionHarness>
      </div>
    ),
  ],
  tags: ["ai-generated"],
  title: "Delivery/DeliveryOrderCard",
} satisfies Meta<typeof DeliveryOrderCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SingleBookSingleShipment: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Yakaboo")).toBeVisible());
    await expect(canvas.getByText("ORD-10241 · 5 лип. 2026")).toBeVisible();
    await expect(canvas.getByText("545 UAH")).toBeVisible();
    await expect(canvas.getByText("480 UAH")).toBeVisible();
    await expect(canvas.getByText("1 книга")).toBeVisible();
    await expect(canvas.getByText("Таємна історія")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Позначити отриманою" })).toBeNull();
  },
};

export const MultipleBooksSingleShipment: Story = {
  args: { model: deliveryOrderCards.multipleBooks },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Читайлик")).toBeVisible());
    await expect(canvas.getByText("1 250 UAH")).toBeVisible();
    await expect(canvas.getByText("3 книги")).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    await expect(canvas.queryByRole("button", { name: "Позначити отриманою" })).toBeNull();
  },
};

export const MultipleShipments: Story = {
  args: { model: deliveryOrderCards.multiShipment },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Book Depository")).toBeVisible());
    await expect(canvas.getByText("Готова до отримання")).toBeVisible();
    await expect(canvas.getByText("Затримується")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Позначити отриманою" })).toBeVisible();
  },
};

export const NotShippedYet: Story = {
  args: { model: deliveryOrderCards.notShipped },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Книгарня Є")).toBeVisible());
    await expect(canvas.getByText("Ще не відправлено")).toBeVisible();
    await expect(canvas.getByText("Замовлено")).toBeVisible();
    await expect(canvas.queryByText("Трекінг")).toBeNull();
  },
};

export const WithSelectedShipment: Story = {
  args: { model: deliveryOrderCards.multipleBooks },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Вибрати" }));
    const checkbox = canvas.getByRole("checkbox", { name: /Вибрати посилку/ });
    await userEvent.click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());
  },
};
