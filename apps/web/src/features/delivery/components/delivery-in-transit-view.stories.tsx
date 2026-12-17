import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, waitFor } from "storybook/test";

import type { ContentActivity } from "@/lib/content-state";

import { DeliveryInTransitView } from "./delivery-in-transit-view";
import { DeliveryOrderCard } from "./delivery-order-card";
import { DeliverySummaryCards } from "./delivery-summary-cards";
import { deliveryOrderCardModels } from "./delivery.fixtures";

const summaryNode = (
  <DeliverySummaryCards
    cards={[
      { icon: "truck", label: "У дорозі", value: "5" },
      { icon: "shopping-bag", label: "Активні замовлення", value: "3" },
      { icon: "clock", label: "Очікуються цього тижня", value: "2" },
      { icon: "wallet", label: "Вартість замовлень", value: "1 555 UAH" },
    ]}
    isLoading={false}
    refetchError={null}
  />
);

const IDLE_ACTIVITY: ContentActivity = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
};

const meta = {
  args: {
    activity: IDLE_ACTIVITY,
    content: { kind: "loading" },
    onAddToWishlist: () => {},
    onClearAll: () => {},
    onClearSearch: () => {},
    onGoToBooksToBuy: () => {},
    onLoadMore: () => {},
    onRetry: () => {},
    refetchError: null,
    renderCard: (model) => (
      <DeliveryOrderCard
        key={model.id}
        model={model}
        onCancelBook={() => {}}
        onChangeShipmentStatus={() => {}}
        onEditBook={() => {}}
        onManage={() => {}}
        onReceiveShipment={() => {}}
        onToggleSelectShipment={() => {}}
        preparingEdit={false}
        selectedShipmentIds={new Set()}
        selectionMode={false}
      />
    ),
    showToolbar: false,
    summary: summaryNode,
    toolbar: null,
  },
  component: DeliveryInTransitView,
  parameters: { layout: "fullscreen" },
  tags: ["ai-generated"],
  title: "Delivery/DeliveryInTransitView",
} satisfies Meta<typeof DeliveryInTransitView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Loading: Story = {
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByRole("heading", { name: "Книги в дорозі" })).toBeVisible(),
    );
  },
};

export const ErrorState: Story = {
  args: { content: { kind: "error" } },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Не вдалося завантажити дані")).toBeVisible());
    await expect(canvas.getByRole("button", { name: "Спробувати ще раз" })).toBeVisible();
  },
};

export const Empty: Story = {
  args: { content: { kind: "empty" } },
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByRole("heading", { name: "У тебе ще немає книг у дорозі" })).toBeVisible(),
    );
    await expect(canvas.getByRole("button", { name: "Перейти до списку бажань" })).toBeVisible();
    await expect(canvas.getAllByText("У дорозі").length).toBeGreaterThan(0);
  },
};

export const FilteredEmpty: Story = {
  args: {
    content: { kind: "no-results", reason: "combined" },
    showToolbar: true,
    toolbar: <div />,
  },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Нічого не знайдено")).toBeVisible());
    await expect(canvas.getByRole("button", { name: "Скинути всі умови" })).toBeVisible();
  },
};

export const Ready: Story = {
  args: {
    content: { items: deliveryOrderCardModels, kind: "ready" },
    selectAll: { checked: false, count: 0, onToggle: () => {} },
    showToolbar: true,
    toolbar: <div />,
  },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Таємна історія")).toBeVisible());
    await expect(canvas.getByText("Американські боги")).toBeVisible();
    await expect(canvas.getByText("Ще не відправлено")).toBeVisible();
    await expect(canvas.getByText(/Вибрати всі видимі посилки/)).toBeVisible();
  },
};
