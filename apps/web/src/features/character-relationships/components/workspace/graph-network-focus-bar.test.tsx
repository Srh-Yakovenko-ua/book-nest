import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkFocusHeading } from "./graph-network-focus-bar";

import { GraphNetworkFocusBar } from "./graph-network-focus-bar";

const copy = {
  focus: messages.relationships.workspace.network.focus,
  scope: messages.relationships.workspace.network.stats.scope,
  ungrouped: messages.relationships.workspace.cluster.ungrouped,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const GROUP = "House Stark";

const HEADINGS = {
  filtered: {
    kind: "filtered",
    label: { kind: "group", name: GROUP },
    totals: { linkedGroups: 0, members: 0 },
  },
  group: {
    kind: "group",
    label: { kind: "group", name: GROUP },
    totals: { linkedGroups: 2, members: 10 },
  },
  unconfirmed: { kind: "unconfirmed" },
  ungrouped: {
    kind: "group",
    label: { kind: "ungrouped" },
    totals: { linkedGroups: 3, members: 7 },
  },
} satisfies Record<string, GraphNetworkFocusHeading>;

const STAT_LABELS = {
  groupMembers: translate("network.focus.stats.members", { kind: "group" }),
  linkedGroups: copy.focus.stats.linkedGroups,
  ungroupedMembers: translate("network.focus.stats.members", { kind: "ungrouped" }),
};

function renderBar(overrides: Partial<ComponentProps<typeof GraphNetworkFocusBar>> = {}) {
  renderWithProviders(
    <GraphNetworkFocusBar
      heading={HEADINGS.group}
      onBack={vi.fn()}
      onOpenMembers={null}
      scope="all"
      {...overrides}
    />,
  );
}

function statsList(): HTMLElement {
  return screen.getByRole("list", { name: copy.focus.stats.label });
}

function statTexts(): (null | string)[] {
  return within(statsList())
    .getAllByRole("listitem")
    .map((item) => item.textContent);
}

describe("GraphNetworkFocusBar heading", () => {
  it("titles the bar after the open group beside the way back to all groups", () => {
    renderBar();

    const breadcrumb = within(screen.getByRole("navigation", { name: copy.focus.breadcrumb }));
    expect(breadcrumb.getByRole("button", { name: copy.focus.overview })).toBeInTheDocument();
    expect(breadcrumb.getByRole("heading", { level: 2, name: GROUP })).toBeInTheDocument();
  });

  it("goes back to all groups from the breadcrumb", async () => {
    const onBack = vi.fn();
    const onOpenMembers = vi.fn();
    renderBar({ onBack, onOpenMembers });

    await userEvent.click(screen.getByRole("button", { name: copy.focus.overview }));

    expect(onBack).toHaveBeenCalledOnce();
    expect(onOpenMembers).not.toHaveBeenCalled();
  });

  it("titles the bar as the group map while the group is not confirmed yet", () => {
    renderBar({ heading: HEADINGS.unconfirmed });

    expect(screen.getByRole("heading", { level: 2, name: copy.focus.pending })).toBeInTheDocument();
  });
});

describe("GraphNetworkFocusBar counters", () => {
  it("counts the 10 characters of the group and its 2 linked groups", () => {
    renderBar();

    expect(statTexts()).toEqual([`${STAT_LABELS.groupMembers}10`, `${STAT_LABELS.linkedGroups}2`]);
  });

  it("titles the ungrouped characters without a group name and counts them as characters", () => {
    renderBar({ heading: HEADINGS.ungrouped });

    expect(screen.getByRole("heading", { level: 2, name: copy.ungrouped })).toBeInTheDocument();
    expect(statTexts()).toEqual([
      `${STAT_LABELS.ungroupedMembers}7`,
      `${STAT_LABELS.linkedGroups}3`,
    ]);
  });

  it.each([
    { heading: HEADINGS.group, kind: "group" },
    { heading: HEADINGS.ungrouped, kind: "ungrouped" },
  ] as const)(
    "explains from its info button which linked groups count for a $kind bucket",
    async ({ heading, kind }) => {
      renderBar({ heading });

      await userEvent.click(
        screen.getByRole("button", { name: copy.focus.stats.linkedGroupsHintLabel }),
      );

      expect(
        await screen.findByRole("dialog", { name: copy.focus.stats.linkedGroupsHintLabel }),
      ).toHaveTextContent(translate("network.focus.stats.linkedGroupsHint", { kind }));
    },
  );

  it("shows zero counters noted as filtered for a group the filters emptied", () => {
    renderBar({ heading: HEADINGS.filtered, scope: "filtered" });

    expect(statTexts()).toEqual([`${STAT_LABELS.groupMembers}0`, `${STAT_LABELS.linkedGroups}0`]);
    expect(screen.getByText(copy.scope.filtered)).toBeInTheDocument();
    expect(statsList()).toHaveAccessibleDescription(copy.scope.filtered);
  });

  it("keeps the counts of a partial network and notes they cover only the received part", () => {
    renderBar({ scope: "partial" });

    expect(statTexts()).toEqual([`${STAT_LABELS.groupMembers}10`, `${STAT_LABELS.linkedGroups}2`]);
    expect(statsList()).toHaveAccessibleDescription(copy.scope.partial);
  });

  it("notes both the filters and the partial network on the counters", () => {
    renderBar({ scope: "partialFiltered" });

    const list = statsList();
    expect(list).toHaveAccessibleDescription(expect.stringContaining(copy.scope.filtered));
    expect(list).toHaveAccessibleDescription(expect.stringContaining(copy.scope.partial));
  });

  it("adds no note while the counters cover the whole network", () => {
    renderBar();

    expect(statsList()).not.toHaveAccessibleDescription();
  });

  it("shows no counters and no number while the group is not confirmed yet", () => {
    renderBar({ heading: HEADINGS.unconfirmed });

    expect(screen.queryByRole("list", { name: copy.focus.stats.label })).not.toBeInTheDocument();
    expect(screen.queryByText(/\d/)).not.toBeInTheDocument();
  });
});

describe("GraphNetworkFocusBar character list", () => {
  it("offers no character list when it cannot be opened", () => {
    renderBar();

    expect(screen.queryByRole("button", { name: copy.focus.openMembers })).not.toBeInTheDocument();
  });

  it("opens the character list from its button", async () => {
    const onOpenMembers = vi.fn();
    renderBar({ onOpenMembers });

    await userEvent.click(screen.getByRole("button", { name: copy.focus.openMembers }));

    expect(onOpenMembers).toHaveBeenCalledOnce();
  });

  it("names the character list in a tooltip once its button takes keyboard focus", async () => {
    renderBar({ onOpenMembers: vi.fn() });
    const button = screen.getByRole("button", { name: copy.focus.openMembers });

    await userEvent.tab({ shift: true });

    expect(button).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(copy.focus.openMembers);
    expect(button).toHaveAccessibleName(copy.focus.openMembers);
  });
});
