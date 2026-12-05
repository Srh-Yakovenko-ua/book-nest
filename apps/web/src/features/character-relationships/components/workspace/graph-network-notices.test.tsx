import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type {
  GraphPresentationNotice,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphNetworkNotice } from "./graph-network-notices";

import { GraphNetworkNotices } from "./graph-network-notices";

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.network.notices",
});

const BLOCKED = {
  filters: ["groups"],
  kind: "blocked",
  name: "Arya Stark",
  target: "character",
} as const satisfies GraphNetworkNotice;

const BLOCKED_GROUP = {
  filters: ["relationships", "roles"],
  kind: "blocked",
  name: "Stark",
  target: "group",
} as const satisfies GraphNetworkNotice;

function politeLiveRegions(): HTMLElement[] {
  return screen.getAllByText((_, element) => element?.getAttribute("aria-live") === "polite");
}

function presentationWith(notices: readonly GraphPresentationNotice[]): GraphWorkspacePresentation {
  return {
    aggregates: [],
    characters: new Map(),
    clusters: new Map(),
    connections: [],
    counters: {
      characters: 0,
      groups: 0,
      kind: "networkOverview",
      pairs: 0,
      relations: 0,
    },
    edges: [],
    empty: null,
    genealogy: null,
    network: null,
    notices,
    person: null,
    positions: new Map(),
    rootId: null,
    tree: null,
  };
}

function renderNotices(overrides: Partial<ComponentProps<typeof GraphNetworkNotices>> = {}) {
  const noticesWith = (props: typeof overrides) => (
    <GraphNetworkNotices
      notices={[]}
      onConfirmOverwrite={vi.fn()}
      onDismiss={vi.fn()}
      onDismissOverwrite={vi.fn()}
      onResetBlocked={vi.fn()}
      onResetFilters={vi.fn()}
      pendingOverwrite={false}
      presentation={presentationWith([])}
      {...props}
    />
  );
  const view = renderWithProviders(noticesWith(overrides));
  return { rerender: (next: typeof overrides) => view.rerender(noticesWith(next)) };
}

function showBlockedAction(): HTMLElement {
  return screen.getByRole("button", {
    name: translate("resetBlockedLabel", {
      action: translate("resetBlocked", { count: BLOCKED.filters.length }),
      filters: copy.network.notices.blockedFilters.groups,
      name: BLOCKED.name,
      target: BLOCKED.target,
    }),
  });
}

describe("GraphNetworkNotices", () => {
  it("says the characters have no links yet in a compact line, not a status", () => {
    renderNotices({ presentation: presentationWith(["networkUnlinked"]) });

    expect(screen.getByText(copy.notices.networkUnlinked)).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers no action next to the hint that the characters have no links", () => {
    renderNotices({ presentation: presentationWith(["networkUnlinked"]) });

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("announces a later hint as plain text through a live region already on the page", () => {
    const view = renderNotices();
    const regions = politeLiveRegions();

    view.rerender({ presentation: presentationWith(["networkUnlinkedFiltered"]) });

    const hint = copy.notices.networkUnlinkedFiltered;
    expect(regions.filter((region) => within(region).queryByText(hint) !== null)).toHaveLength(1);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("says the current filters leave the characters without links", () => {
    renderNotices({ presentation: presentationWith(["networkUnlinkedFiltered"]) });

    expect(screen.getByText(copy.notices.networkUnlinkedFiltered)).toBeInTheDocument();
    expect(screen.queryByText(copy.notices.networkUnlinked)).not.toBeInTheDocument();
  });

  it("says the searched character is hidden by the filters and shows it on request", async () => {
    const onResetBlocked = vi.fn();
    renderNotices({ notices: [BLOCKED], onResetBlocked });

    expect(
      screen.getByText(
        translate("blocked", {
          filters: copy.network.notices.blockedFilters.groups,
          name: BLOCKED.name,
          target: BLOCKED.target,
        }),
      ),
    ).toBeInTheDocument();
    await userEvent.click(showBlockedAction());

    expect(onResetBlocked).toHaveBeenCalledOnce();
  });

  it("shows the singular reset action for a character hidden by one filter", () => {
    renderNotices({ notices: [BLOCKED] });

    expect(showBlockedAction()).toHaveTextContent(translate("resetBlocked", { count: 1 }));
  });

  it("names the plural reset action after a group hidden by several filters", () => {
    renderNotices({ notices: [BLOCKED_GROUP] });
    const action = translate("resetBlocked", { count: 2 });
    const { relationships, roles } = copy.network.notices.blockedFilters;

    expect(
      screen.getByRole("button", {
        name: translate("resetBlockedLabel", {
          action,
          filters: `${relationships} і ${roles}`,
          name: BLOCKED_GROUP.name,
          target: BLOCKED_GROUP.target,
        }),
      }),
    ).toHaveTextContent(action);
  });

  it("moves focus to the show character action of a character hidden by the filters", () => {
    renderNotices({ notices: [BLOCKED] });

    expect(showBlockedAction()).toHaveFocus();
  });

  it("dismisses a notice by its kind", async () => {
    const onDismiss = vi.fn();
    renderNotices({ notices: [{ kind: "focusMissing" }], onDismiss });

    expect(screen.getByText(copy.network.notices.focusMissing)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.network.notices.dismiss }));

    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("focusMissing");
  });

  it("warns that the map shows only part of the network when the data is truncated", () => {
    renderNotices({ presentation: presentationWith(["networkTruncated"]) });

    expect(screen.getByText(copy.notices.networkTruncated)).toBeInTheDocument();
  });
});
