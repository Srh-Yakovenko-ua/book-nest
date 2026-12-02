import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type {
  GraphPresentationNotice,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";

import { GraphNetworkNotices } from "./graph-network-notices";

const copy = messages.relationships.workspace;

const BOOK_ID = "b0b0b0b0-0000-4000-8000-000000000000";

const BLOCKED = { kind: "blocked", name: "Arya Stark" } as const;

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
      shownGroups: 0,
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
  renderWithProviders(
    <GraphNetworkNotices
      bookId={BOOK_ID}
      hasActiveFilters={false}
      notices={[]}
      onConfirmOverwrite={vi.fn()}
      onDismiss={vi.fn()}
      onDismissOverwrite={vi.fn()}
      onOpenMapView={vi.fn()}
      onResetBlocked={vi.fn()}
      onResetFilters={vi.fn()}
      pendingOverwrite={false}
      presentation={presentationWith([])}
      {...overrides}
    />,
  );
}

function showBlockedAction(): HTMLElement {
  return screen.getByRole("button", {
    name: `${copy.network.notices.resetBlocked} ${BLOCKED.name}`,
  });
}

describe("GraphNetworkNotices", () => {
  it("hints that the characters have no links yet when no filter is active", () => {
    renderNotices({ presentation: presentationWith(["networkUnlinked"]) });

    expect(screen.getByRole("status")).toHaveTextContent(copy.network.states.noLinks.title);
    expect(screen.getByRole("status")).toHaveTextContent(copy.notices.networkUnlinked);
    expect(
      screen.queryByRole("button", { name: copy.network.states.filtered.action }),
    ).not.toBeInTheDocument();
  });

  it("leads to the book characters list from the unlinked network when no filter is active", () => {
    renderNotices({ presentation: presentationWith(["networkUnlinked"]) });

    expect(screen.getByRole("link", { name: copy.network.states.noLinks.action })).toHaveAttribute(
      "href",
      `/books/${BOOK_ID}?tab=characters&charactersView=list`,
    );
  });

  it("offers the filter reset instead of the characters list when filters hide the links", () => {
    renderNotices({ hasActiveFilters: true, presentation: presentationWith(["networkUnlinked"]) });

    expect(
      screen.getByRole("button", { name: copy.network.states.filtered.action }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: copy.network.states.noLinks.action }),
    ).not.toBeInTheDocument();
  });

  it("blames the filters for the missing links and resets them on request", async () => {
    const onResetFilters = vi.fn();
    renderNotices({
      hasActiveFilters: true,
      onResetFilters,
      presentation: presentationWith(["networkUnlinked"]),
    });

    expect(screen.getByRole("status")).toHaveTextContent(copy.network.states.filtered.title);
    expect(screen.getByRole("status")).not.toHaveTextContent(copy.network.states.noLinks.title);
    await userEvent.click(
      screen.getByRole("button", { name: copy.network.states.filtered.action }),
    );

    expect(onResetFilters).toHaveBeenCalledOnce();
  });

  it("says the role of the characters is unset and opens the map view on request", async () => {
    const onOpenMapView = vi.fn();
    renderNotices({ onOpenMapView, presentation: presentationWith(["importanceUnknown"]) });

    expect(screen.getByText(copy.notices.importanceUnknown)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.network.notices.mapView }));

    expect(onOpenMapView).toHaveBeenCalledOnce();
  });

  it("offers no map view action for the unset role when the view cannot be opened", () => {
    renderNotices({ onOpenMapView: null, presentation: presentationWith(["importanceUnknown"]) });

    expect(screen.getByText(copy.notices.importanceUnknown)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.network.notices.mapView }),
    ).not.toBeInTheDocument();
  });

  it("says the searched character is hidden by the filters and shows it on request", async () => {
    const onResetBlocked = vi.fn();
    renderNotices({ notices: [BLOCKED], onResetBlocked });

    expect(screen.getByText(copy.network.notices.blocked)).toBeInTheDocument();
    await userEvent.click(showBlockedAction());

    expect(onResetBlocked).toHaveBeenCalledOnce();
  });

  it("names the show character action after the hidden character", () => {
    renderNotices({ notices: [BLOCKED] });

    expect(showBlockedAction()).toHaveTextContent(copy.network.notices.resetBlocked);
  });

  it("moves focus to the show character action of a character hidden by the filters", () => {
    renderNotices({ notices: [BLOCKED] });

    expect(showBlockedAction()).toHaveFocus();
  });

  it("says the group no longer matches the filters and resets them on request", async () => {
    const onResetFilters = vi.fn();
    renderNotices({ notices: [{ kind: "groupFiltered" }], onResetFilters });

    expect(screen.getByText(copy.network.notices.groupFiltered)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: copy.filters.reset }));

    expect(onResetFilters).toHaveBeenCalledOnce();
  });

  it("dismisses a notice by its kind", async () => {
    const onDismiss = vi.fn();
    renderNotices({ notices: [{ kind: "groupFiltered" }], onDismiss });

    await userEvent.click(screen.getByRole("button", { name: copy.network.notices.dismiss }));

    expect(onDismiss).toHaveBeenCalledExactlyOnceWith("groupFiltered");
  });

  it("warns that the map shows only part of the network when the data is truncated", () => {
    renderNotices({ presentation: presentationWith(["networkTruncated"]) });

    expect(screen.getByText(copy.notices.networkTruncated)).toBeInTheDocument();
  });
});
