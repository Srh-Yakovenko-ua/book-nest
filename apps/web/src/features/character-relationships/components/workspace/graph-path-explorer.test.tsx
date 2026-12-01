import type { CharacterRelationshipPathView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeCharacterDetails } from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { GraphPathExplorer } from "./graph-path-explorer";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const copy = messages.relationships.workspace;

const categoryNames = messages.relationships.categories;

const typeNames = messages.relationships.types;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const { book: BOOK, ciri: CIRI, geralt: GERALT, yennefer: YENNEFER } = RELATIONSHIP_FIXTURE;

const CAST = [GERALT, CIRI, YENNEFER];

const API = {
  character: (characterId: string) => `/api/books/${BOOK.id}/characters/${characterId}`,
  path: "/api/character-relationships/path",
} as const;

const READER: GraphReaderKey = { currentPage: 120, finishedAt: null, readingStatus: "reading" };

const SEARCH = {
  both: { from: GERALT.id, to: CIRI.id },
  filters: { categories: "social", types: "friend_of" },
  network: { view: "network" },
} as const;

const FOUND_PATH: CharacterRelationshipPathView = {
  edges: [
    makeRelationshipGraphEdge({
      category: "mentorship",
      id: "edge-yennefer-geralt",
      source: YENNEFER.id,
      target: GERALT.id,
      type: "protector_of",
    }),
    makeRelationshipGraphEdge({
      category: "mentorship",
      id: "edge-yennefer-ciri",
      source: YENNEFER.id,
      target: CIRI.id,
      type: "mentor_of",
    }),
  ],
  found: true,
  fromId: GERALT.id,
  nodes: [GERALT, YENNEFER, CIRI].map(({ id, name }) => makeRelationshipGraphNode({ id, name })),
  searchLimited: false,
  toId: CIRI.id,
};

const NO_PATH: CharacterRelationshipPathView = {
  edges: [],
  found: false,
  fromId: GERALT.id,
  nodes: [],
  searchLimited: false,
  toId: CIRI.id,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function explorerFor({
  actions = makeActions(),
  search,
}: {
  actions?: GraphWorkspaceState["actions"];
  search: Record<string, string>;
}) {
  return (
    <GraphPathExplorer
      actions={actions}
      bookId={BOOK.id}
      params={loadGraphWorkspaceParams(new URLSearchParams({ path: "1", ...search }))}
      reader={READER}
      relationshipActions={{}}
      widthClass="wide"
    />
  );
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function makeActions(): GraphWorkspaceState["actions"] {
  return {
    chooseCharacter: vi.fn(),
    clearCharacter: vi.fn(),
    clearNetworkFocus: vi.fn(),
    closePath: vi.fn(),
    exploreFromPath: vi.fn(),
    focusNetworkGroup: vi.fn(),
    makeCenter: vi.fn(),
    openPath: vi.fn(),
    openTree: vi.fn(),
    resetFilters: vi.fn(),
    resetMap: vi.fn(),
    resetNetworkMap: vi.fn(),
    resetTreeLinks: vi.fn(),
    setDepth: vi.fn(),
    setFilters: vi.fn(),
    setGenerations: vi.fn(),
    setNetworkGroup: vi.fn(),
    setPathEndpoints: vi.fn(),
    setPersonMode: vi.fn(),
    setTreeOptions: vi.fn(),
    setTreeScope: vi.fn(),
    setView: vi.fn(),
  };
}

function pathRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === API.path);
}

function pathRow(index: number): HTMLElement {
  const sequence = screen.getByRole("list", { name: copy.path.sequence });
  const row = within(sequence).getAllByRole("listitem")[index];
  if (row === undefined) throw new Error(`The path shows no row ${index}`);
  return row;
}

function renderExplorer(options: {
  actions?: GraphWorkspaceState["actions"];
  search: Record<string, string>;
}) {
  return renderWithProviders(explorerFor(options));
}

function serve(path: () => Promise<Response>) {
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    const route = `${init?.method ?? "GET"} ${url.pathname}`;
    const character = CAST.find((member) => route === `GET ${API.character(member.id)}`);
    if (character !== undefined) {
      return json(makeCharacterDetails({ id: character.id, name: character.name }));
    }
    if (route === `GET ${API.path}`) return path();
    return Promise.reject(new Error(`unexpected fetch: ${route}`));
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  serve(() => json(NO_PATH));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphPathExplorer focus on open", () => {
  it("focuses the second character field when only the first is chosen", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    await screen.findByText(GERALT.name);

    expect(screen.getByRole("combobox", { name: copy.path.to })).toHaveFocus();
  });

  it("focuses the first character field while it is empty", async () => {
    renderExplorer({ search: { to: CIRI.id } });

    await screen.findByText(CIRI.name);

    expect(screen.getByRole("combobox", { name: copy.path.from })).toHaveFocus();
  });

  it("focuses the title when both characters are chosen", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.notFound);

    expect(screen.getByRole("heading", { level: 2, name: copy.path.title })).toHaveFocus();
  });
});

describe("GraphPathExplorer active filters", () => {
  it.each<{ filter: string; search: Record<string, string> }>([
    { filter: "a category", search: { categories: "social" } },
    { filter: "a type", search: { types: "friend_of" } },
  ])("explains after the context that $filter narrows every step", ({ search }) => {
    renderExplorer({ search });

    expect(screen.getByText(`${copy.path.context} ${copy.path.filtered}`)).toBeInTheDocument();
  });

  it("offers a remove button for each active filter and a reset", () => {
    renderExplorer({ search: SEARCH.filters });

    const active = screen.getByRole("group", { name: copy.filters.active });
    expect(
      within(active).getByRole("button", {
        name: translate("filters.remove", { label: categoryNames.social }),
      }),
    ).toBeInTheDocument();
    expect(
      within(active).getByRole("button", {
        name: translate("filters.remove", { label: typeNames.friend_of }),
      }),
    ).toBeInTheDocument();
    expect(within(active).getByRole("button", { name: copy.filters.reset })).toBeInTheDocument();
  });

  it("removes only the chosen filter through the workspace actions", async () => {
    const setFilters = vi.fn();
    renderExplorer({ actions: { ...makeActions(), setFilters }, search: SEARCH.filters });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("filters.remove", { label: categoryNames.social }),
      }),
    );

    expect(setFilters).toHaveBeenCalledExactlyOnceWith({ categories: [], types: ["friend_of"] });
  });

  it("resets the filters through the workspace actions", async () => {
    const resetFilters = vi.fn();
    renderExplorer({ actions: { ...makeActions(), resetFilters }, search: SEARCH.filters });

    await userEvent.click(screen.getByRole("button", { name: copy.filters.reset }));

    expect(resetFilters).toHaveBeenCalledOnce();
  });

  it("shows neither the filter note nor the filter group without filters", () => {
    renderExplorer({ search: {} });

    expect(screen.getByText(copy.path.context)).toBeInTheDocument();
    expect(screen.queryByText(copy.path.filtered, { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: copy.filters.active })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer found path", () => {
  beforeEach(() => {
    serve(() => json(FOUND_PATH));
  });

  it("states how many steps the found path takes", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(translate("path.found", { count: 2 }))).toBeInTheDocument();
  });

  it("lists every participant in the route order", async () => {
    renderExplorer({ search: SEARCH.both });

    const sequence = await screen.findByRole("list", { name: copy.path.sequence });

    expect(within(sequence).getAllByRole("listitem")).toHaveLength(3);
    expect(within(pathRow(0)).getByText(GERALT.name)).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(YENNEFER.name)).toBeInTheDocument();
    expect(within(pathRow(2)).getByText(CIRI.name)).toBeInTheDocument();
  });

  it("labels each step with its number and its relationship type", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByRole("list", { name: copy.path.sequence });

    expect(within(pathRow(0)).getByText(translate("path.step", { index: 1 }))).toBeInTheDocument();
    expect(within(pathRow(0)).getByText(typeNames.protector_of)).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(translate("path.step", { index: 2 }))).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(typeNames.mentor_of)).toBeInTheDocument();
    expect(
      within(pathRow(2)).queryByText(translate("path.step", { index: 3 })),
    ).not.toBeInTheDocument();
  });

  it("reads each step from its edge source to its target even against the route", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByRole("list", { name: copy.path.sequence });

    expect(
      within(pathRow(0)).getByText(
        translate("path.direction.forward", { source: YENNEFER.name, target: GERALT.name }),
      ),
    ).toBeInTheDocument();
    expect(
      within(pathRow(1)).getByText(
        translate("path.direction.forward", { source: YENNEFER.name, target: CIRI.name }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        translate("path.direction.forward", { source: GERALT.name, target: YENNEFER.name }),
      ),
    ).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer without a route", () => {
  it("says no readable route connects the two characters", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(copy.path.notFound)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer failed search", () => {
  beforeEach(() => {
    serve(
      vi
        .fn<() => Promise<Response>>()
        .mockImplementationOnce(() => json({ message: "Path search failed" }, 400))
        .mockImplementation(() => json(NO_PATH)),
    );
  });

  it("says the search failed and offers a retry", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(copy.path.error)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.path.retry })).toBeInTheDocument();
  });

  it("searches the path again from the retry button", async () => {
    renderExplorer({ search: SEARCH.both });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.retry }));

    expect(await screen.findByText(copy.path.notFound)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(2);
  });
});

describe("GraphPathExplorer in the person view", () => {
  it("searches the path at once with no run button", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(copy.path.notFound)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: copy.path.network.run })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer form in the network view", () => {
  it("titles the form as the link between characters and explains it", () => {
    renderExplorer({ search: SEARCH.network });

    expect(
      screen.getByRole("heading", { level: 2, name: copy.path.network.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.path.network.lead)).toBeInTheDocument();
  });

  it("names its two fields the first and the second character next to a swap", () => {
    renderExplorer({ search: SEARCH.network });

    expect(screen.getByRole("combobox", { name: copy.path.network.from })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: copy.path.network.to })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.path.swap })).toBeInTheDocument();
  });

  it("keeps the run disabled while only one character is chosen", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });

    await screen.findByText(GERALT.name);

    const run = screen.getByRole("button", { name: copy.path.network.run });
    expect(run).toBeDisabled();
    expect(run).toHaveAccessibleDescription(copy.path.idle);
  });

  it("keeps the run disabled and says why when the same character is chosen twice", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id, to: GERALT.id } });

    expect(await screen.findByText(copy.path.same)).toBeInTheDocument();
    const run = screen.getByRole("button", { name: copy.path.network.run });
    expect(run).toBeDisabled();
    expect(run).toHaveAccessibleDescription(copy.path.same);
    expect(pathRequests()).toHaveLength(0);
  });

  it("sends no path request for a chosen pair until the run is pressed", async () => {
    const view = renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });
    await screen.findByText(GERALT.name);

    view.rerender(explorerFor({ search: { ...SEARCH.network, ...SEARCH.both } }));
    await screen.findByText(CIRI.name);
    const run = screen.getByRole("button", { name: copy.path.network.run });
    await waitFor(() => expect(run).toBeEnabled());

    expect(pathRequests()).toHaveLength(0);
    await userEvent.click(run);

    expect(await screen.findByText(copy.path.notFound)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });
});

describe("GraphPathExplorer result in the network view", () => {
  beforeEach(() => {
    serve(() => json(FOUND_PATH));
  });

  it("shows the result of a link that comes with both characters without a press", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(await screen.findByText(copy.path.network.found)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });

  it("sums a three character path up as two links and one character between", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(
      await screen.findByText(translate("path.network.summary", { intermediates: 1, steps: 2 })),
    ).toBeInTheDocument();
  });

  it("offers to change the characters and to go back to the map under the result", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    await screen.findByText(copy.path.network.found);

    expect(screen.getByRole("button", { name: copy.path.network.change })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.path.network.back })).toHaveLength(2);
  });

  it("leaves the result actions out before the run", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });

    await screen.findByText(GERALT.name);

    expect(
      screen.queryByRole("button", { name: copy.path.network.change }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.path.network.back })).toHaveLength(1);
  });

  it("drops the result once the characters are swapped", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.network.found);

    await userEvent.click(screen.getByRole("button", { name: copy.path.swap }));

    expect(screen.queryByText(copy.path.network.found)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
    expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith({
      from: CIRI.id,
      to: GERALT.id,
    });
  });

  it("drops the result and sends no new request once an endpoint changes", async () => {
    const view = renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.network.found);

    view.rerender(explorerFor({ search: { ...SEARCH.network, from: GERALT.id, to: YENNEFER.id } }));
    await screen.findByText(YENNEFER.name);

    expect(screen.queryByText(copy.path.network.found)).not.toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });

  it("drops the result and moves the focus to the first field to change the characters", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.network.found);

    await userEvent.click(screen.getByRole("button", { name: copy.path.network.change }));

    expect(screen.queryByText(copy.path.network.found)).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: copy.path.network.from })).toHaveFocus();
  });
});

describe("GraphPathExplorer limited search in the network view", () => {
  beforeEach(() => {
    serve(() => json({ ...NO_PATH, searchLimited: true }));
  });

  it("says the search stopped at its limit instead of claiming no link exists", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(await screen.findByText(copy.path.limited)).toBeInTheDocument();
    expect(screen.queryByText(copy.path.notFound)).not.toBeInTheDocument();
  });
});
