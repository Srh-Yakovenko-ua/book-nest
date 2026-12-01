import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { NetworkBucket } from "../../model/workspace/graph-network-index";

import { GraphNetworkOverviewBudget } from "./graph-network-overview-budget";

const copy = messages.relationships.workspace.network.overview;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.network.overview",
});

const SHOW_MORE_PREFIX = copy.showMore.slice(0, copy.showMore.indexOf("{"));

const SHOW_ALL_PREFIX = copy.showAll.slice(0, copy.showAll.indexOf("{"));

function bucketsOf(count: number): NetworkBucket[] {
  return Array.from({ length: count }, (_, index): NetworkBucket => ({
    id: `cluster:group:house-${index + 1}`,
    key: `house-${index + 1}`,
    label: { kind: "group", name: `House ${index + 1}` },
    memberIds: [],
  }));
}

function budget(): HTMLElement {
  return screen.getByRole("group", { name: copy.label });
}

function renderBudget({
  hidden,
  nextBucketCount,
  onMoreClusters = vi.fn(),
  shown,
}: {
  hidden: number;
  nextBucketCount: number;
  onMoreClusters?: ComponentProps<typeof GraphNetworkOverviewBudget>["onMoreClusters"];
  shown: number;
}) {
  renderWithProviders(
    <GraphNetworkOverviewBudget
      controlsPosition="top-right"
      onMoreClusters={onMoreClusters}
      scene={{
        buckets: bucketsOf(shown),
        hasMoreBuckets: hidden > 0,
        hiddenBucketCount: hidden,
        kind: "overview",
        links: [],
        nextBucketCount,
      }}
    />,
  );
}

describe("GraphNetworkOverviewBudget", () => {
  it("says the map shows 12 of 22 groups and offers all 10 remaining ones", () => {
    renderBudget({ hidden: 10, nextBucketCount: 10, shown: 12 });

    expect(
      within(budget()).getByText(translate("shown", { shown: 12, total: 22 })),
    ).toBeInTheDocument();
    expect(
      within(budget()).getByRole("button", { name: translate("showAll", { count: 10 }) }),
    ).toBeInTheDocument();
  });

  it("offers all remaining groups when exactly 12 are left", () => {
    renderBudget({ hidden: 12, nextBucketCount: 12, shown: 12 });

    expect(
      within(budget()).getByRole("button", { name: translate("showAll", { count: 12 }) }),
    ).toBeInTheDocument();
  });

  it("offers 12 more groups when 18 of 30 are left", () => {
    renderBudget({ hidden: 18, nextBucketCount: 12, shown: 12 });

    expect(
      within(budget()).getByText(translate("shown", { shown: 12, total: 30 })),
    ).toBeInTheDocument();
    expect(
      within(budget()).getByRole("button", { name: translate("showMore", { count: 12 }) }),
    ).toBeInTheDocument();
    expect(
      within(budget()).queryByRole("button", { name: (name) => name.startsWith(SHOW_ALL_PREFIX) }),
    ).not.toBeInTheDocument();
  });

  it("offers the size of the next page when a revealed group already sits on it", () => {
    renderBudget({ hidden: 20, nextBucketCount: 9, shown: 15 });

    expect(
      within(budget()).getByRole("button", { name: translate("showMore", { count: 9 }) }),
    ).toBeInTheDocument();
  });

  it("offers no more groups when every group is on the map", () => {
    renderBudget({ hidden: 0, nextBucketCount: 0, shown: 9 });

    expect(
      within(budget()).getByText(translate("shown", { shown: 9, total: 9 })),
    ).toBeInTheDocument();
    expect(within(budget()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("asks for more groups when the show more button is clicked", async () => {
    const onMoreClusters = vi.fn();
    renderBudget({ hidden: 18, nextBucketCount: 12, onMoreClusters, shown: 12 });

    await userEvent.click(
      screen.getByRole("button", { name: (name) => name.startsWith(SHOW_MORE_PREFIX) }),
    );

    expect(onMoreClusters).toHaveBeenCalledOnce();
  });
});
