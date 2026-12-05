import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { makeBookCharacterSummary } from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { NetworkFocusUnconfirmedReason } from "../../model/workspace/graph-network-scope";

import { RELATIONSHIP_FIXTURE } from "../../model/relationships.fixtures";
import {
  GraphNetworkEmptyState,
  GraphNetworkFocusUnconfirmedState,
} from "./graph-network-empty-state";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => router,
}));

const states = messages.relationships.workspace.network.states;

const noGroups = messages.relationships.workspace.states.networkNoGroups;

const { book: BOOK } = RELATIONSHIP_FIXTURE;

const API = { summary: `/api/books/${BOOK.id}/character-summary` } as const;

const CHARACTERS_PATH = `/books/${BOOK.id}?tab=characters&charactersView=list`;

const SUMMARIES = {
  empty: makeBookCharacterSummary({ bookId: BOOK.id, totalVisibleCharacters: 0 }),
  withCharacters: makeBookCharacterSummary({ bookId: BOOK.id, totalVisibleCharacters: 4 }),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function renderEmptyState(overrides: Partial<ComponentProps<typeof GraphNetworkEmptyState>> = {}) {
  renderWithProviders(
    <GraphNetworkEmptyState
      book={makeBookView({ id: BOOK.id })}
      empty="networkEmpty"
      onResetFilters={vi.fn()}
      {...overrides}
    />,
  );
}

function renderFocusUnconfirmed(reason: NetworkFocusUnconfirmedReason) {
  const view = renderWithProviders(<GraphNetworkFocusUnconfirmedState reason={reason} />);
  return {
    rerender: (next: NetworkFocusUnconfirmedReason) =>
      view.rerender(<GraphNetworkFocusUnconfirmedState reason={next} />),
  };
}

function serveSummary(summary: () => Promise<Response>) {
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === API.summary) return summary();
    return Promise.reject(new Error(`unexpected fetch: ${url.pathname}`));
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  serveSummary(() => json(SUMMARIES.withCharacters));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphNetworkEmptyState", () => {
  it("says the book has no characters yet when its summary counts none", async () => {
    serveSummary(() => json(SUMMARIES.empty));
    renderEmptyState();

    expect(
      await screen.findByRole("heading", { name: states.noCharacters.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(states.noCharacters.description)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: states.noLinks.title })).not.toBeInTheDocument();
  });

  it("takes the reader to the book characters from the no characters state", async () => {
    serveSummary(() => json(SUMMARIES.empty));
    renderEmptyState();

    await userEvent.click(await screen.findByRole("button", { name: states.noCharacters.action }));

    expect(router.push).toHaveBeenCalledExactlyOnceWith(CHARACTERS_PATH);
  });

  it("says the story of links is only starting when the book has characters", async () => {
    renderEmptyState();

    expect(await screen.findByRole("heading", { name: states.noLinks.title })).toBeInTheDocument();
    expect(screen.getByText(states.noLinks.description)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: states.noCharacters.title }),
    ).not.toBeInTheDocument();
  });

  it("takes the reader to the book characters from the no links state", async () => {
    renderEmptyState();

    await userEvent.click(await screen.findByRole("button", { name: states.noLinks.action }));

    expect(router.push).toHaveBeenCalledExactlyOnceWith(CHARACTERS_PATH);
  });

  it.each([
    { label: "no characters", state: states.noCharacters, summary: SUMMARIES.empty },
    { label: "no links", state: states.noLinks, summary: SUMMARIES.withCharacters },
  ])(
    "announces the $label state as its title and description once loaded",
    async ({ state, summary }) => {
      serveSummary(() => json(summary));
      renderEmptyState();

      await screen.findByRole("heading", { name: state.title });

      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(`${state.title} ${state.description}`);
      expect(within(status).queryByRole("heading")).not.toBeInTheDocument();
    },
  );

  it("announces nothing while the character summary loads", () => {
    serveSummary(() => new Promise<Response>(() => undefined));
    renderEmptyState();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("retries a failed character summary and shows the state it then loads", async () => {
    let attempts = 0;
    serveSummary(() => {
      attempts += 1;
      return attempts === 1 ? json({ message: "Internal error" }, 500) : json(SUMMARIES.empty);
    });
    renderEmptyState();

    await userEvent.click(await screen.findByRole("button", { name: states.error.retry }));

    expect(
      await screen.findByRole("heading", { name: states.noCharacters.title }),
    ).toBeInTheDocument();
  });

  it("says the map failed to load when the character summary fails", async () => {
    serveSummary(() => json({ message: "Internal error" }, 500));
    renderEmptyState();

    expect(await screen.findByRole("heading", { name: states.error.title })).toBeInTheDocument();
    expect(screen.getByText(states.error.description)).toBeInTheDocument();
  });

  it("says no links match the filters and resets them on request", async () => {
    const onResetFilters = vi.fn();
    renderEmptyState({ empty: "filteredEmpty", onResetFilters });

    expect(screen.getByRole("heading", { name: states.filtered.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: states.filtered.action }));

    expect(onResetFilters).toHaveBeenCalledOnce();
  });

  it("says no character matches the chosen filters", () => {
    renderEmptyState({ empty: "filteredEmpty" });

    expect(screen.getByText(states.filtered.description)).toBeInTheDocument();
  });

  it("says the book has no groups yet when the unfiltered network has none", () => {
    renderEmptyState({ empty: "networkNoGroups" });

    expect(screen.getByRole("heading", { name: noGroups.title })).toBeInTheDocument();
    expect(screen.getByText(noGroups.description)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: states.noLinks.title })).not.toBeInTheDocument();
  });

  it("takes the reader to the book characters from the no groups state", async () => {
    renderEmptyState({ empty: "networkNoGroups" });

    await userEvent.click(screen.getByRole("button", { name: noGroups.action }));

    expect(router.push).toHaveBeenCalledExactlyOnceWith(CHARACTERS_PATH);
  });

  it("does not claim the book is empty when only the filters hide every link", () => {
    renderEmptyState({ empty: "filteredEmpty" });

    expect(
      screen.queryByRole("heading", { name: states.noCharacters.title }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: states.noLinks.title })).not.toBeInTheDocument();
  });
});

describe("GraphNetworkFocusUnconfirmedState", () => {
  it("says the map failed to load when the focused group could not be checked", () => {
    renderFocusUnconfirmed({ kind: "error", retry: vi.fn() });

    expect(screen.getByRole("heading", { name: states.error.title })).toBeInTheDocument();
    expect(screen.getByText(states.error.description)).toBeInTheDocument();
  });

  it("retries the load once from the error state", async () => {
    const retry = vi.fn();
    renderFocusUnconfirmed({ kind: "error", retry });

    await userEvent.click(screen.getByRole("button", { name: states.error.retry }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("announces that the group map is loading without showing any state yet", () => {
    renderFocusUnconfirmed({ kind: "loading" });

    expect(screen.getByRole("status")).toHaveTextContent(states.focusUnconfirmed.loading);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("announces the partial network through the status that announced the loading", () => {
    const view = renderFocusUnconfirmed({ kind: "loading" });
    const status = screen.getByRole("status");

    view.rerender({ kind: "partial" });

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent(
      `${states.focusUnconfirmed.title} ${states.focusUnconfirmed.description}`,
    );
  });

  it("announces the failed load through the status that announced the loading", () => {
    const view = renderFocusUnconfirmed({ kind: "loading" });
    const status = screen.getByRole("status");

    view.rerender({ kind: "error", retry: vi.fn() });

    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent(`${states.error.title} ${states.error.description}`);
  });

  it("says the map shows only part of the network when the group is not in it", () => {
    renderFocusUnconfirmed({ kind: "partial" });

    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      states.focusUnconfirmed.title,
    ]);
    expect(screen.getByText(states.focusUnconfirmed.description)).toBeInTheDocument();
  });

  it("does not check the book for characters to call the group gone on a partial network", () => {
    renderFocusUnconfirmed({ kind: "partial" });

    expect(screen.queryByRole("heading", { name: noGroups.title })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
