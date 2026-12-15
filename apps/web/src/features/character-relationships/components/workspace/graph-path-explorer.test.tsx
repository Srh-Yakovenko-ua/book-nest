import type { CharacterGraphEdgeView, CharacterRelationshipPathView, Nullable } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import {
  makeBookCharacterSummary,
  makeCharacterDetails,
} from "@/features/characters/model/characters.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphPathEndpointKey } from "../../model/workspace/graph-path-status";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import {
  makeCharacterPage,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { GraphPathExplorer } from "./graph-path-explorer";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

type CastMember = (typeof CAST)[number];

type DeferredResponse = {
  promise: Promise<Response>;
  release: (response: Promise<Response>) => void;
};

type DirectPathOptions = {
  edge?: Partial<CharacterGraphEdgeView>;
  to?: CastMember;
};

type ExplorerOptions = {
  actions?: GraphWorkspaceState["actions"];
  isSplit?: boolean;
  reader?: GraphReaderKey;
  search: Record<string, string>;
};

type Routes = {
  character: (character: CastMember) => Promise<Response>;
  path: (request: URL) => Promise<Response>;
  roster: (request: URL) => Promise<Response>;
  summary: () => Promise<Response>;
};

const copy = messages.relationships.workspace;

const filtersCopy = messages.common.filters;

const categoryNames = messages.relationships.categories;

const picker = messages.relationships.editor.picker;

const typeNames = messages.relationships.types;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const translateFilters = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

const { book: BOOK, ciri: CIRI, geralt: GERALT, yennefer: YENNEFER } = RELATIONSHIP_FIXTURE;

const BOOK_VIEW = makeBookDetailsView({ id: BOOK.id, title: BOOK.title });

const CAST = [GERALT, CIRI, YENNEFER];

const API = {
  character: (characterId: string) => `/api/books/${BOOK.id}/characters/${characterId}`,
  path: "/api/character-relationships/path",
  roster: `/api/books/${BOOK.id}/characters`,
  summary: `/api/books/${BOOK.id}/character-summary`,
} as const;

const DIRECTION_TEXT = new RegExp(
  [
    "→",
    copy.path.direction.actual.replace(/\{.*/, "").trim(),
    copy.path.direction.symmetric,
    copy.path.direction.unknown,
  ].join("|"),
);

const LATE_ANSWER_SETTLE_MS = 50;

const READER: GraphReaderKey = { currentPage: 120, finishedAt: null, readingStatus: "reading" };

const SEARCH = {
  both: { from: GERALT.id, to: CIRI.id },
  filters: { categories: "social", types: "friend_of" },
  network: { view: "network" },
  swapped: { from: CIRI.id, to: GERALT.id },
} as const;

const UNKNOWN_NAME = "Вільгефорц";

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

const DEFAULT_ROUTES: Routes = {
  character: ({ id, name }) => json(makeCharacterDetails({ id, name })),
  path: () => json(NO_PATH),
  roster: () => json(makeCharacterPage(CAST.map((member) => makeRosterCharacter(member)))),
  summary: () => json(makeSummary(CAST.length)),
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function actual(source: CastMember, target: CastMember): string {
  return translate("path.direction.actual", { source: source.name, target: target.name });
}

function deferredResponse(): DeferredResponse {
  let release: DeferredResponse["release"] = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function explorerFor({
  actions = makeActions(),
  isSplit = true,
  reader = READER,
  search,
}: ExplorerOptions) {
  return (
    <GraphPathExplorer
      actions={actions}
      book={BOOK_VIEW}
      isSplit={isSplit}
      params={loadGraphWorkspaceParams(new URLSearchParams({ path: "1", ...search }))}
      reader={reader}
      relationshipActions={{}}
    />
  );
}

function failOnce<Input>(
  answer: (input: Input) => Promise<Response>,
): (input: Input) => Promise<Response> {
  return vi
    .fn<(input: Input) => Promise<Response>>()
    .mockImplementationOnce(() => json({ message: "Request failed" }, 400))
    .mockImplementation(answer);
}

function field(key: GraphPathEndpointKey): HTMLElement {
  return screen.getByRole("combobox", { name: copy.path[key] });
}

function findClearButton(key: GraphPathEndpointKey): Promise<HTMLElement> {
  return screen.findByRole("button", { name: copy.path.clearField[key] });
}

function findSequence(): Promise<HTMLElement> {
  return screen.findByRole("list", { name: copy.path.sequence });
}

function forward(source: CastMember, target: CastMember): string {
  return translate("path.direction.forward", { source: source.name, target: target.name });
}

function helpButton(): HTMLElement {
  return screen.getByRole("button", { name: copy.path.help.title });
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
    resetNetworkFilters: vi.fn(),
    resetNetworkMap: vi.fn(),
    resetTreeLinks: vi.fn(),
    setDepth: vi.fn(),
    setFilters: vi.fn(),
    setGenerations: vi.fn(),
    setNetworkFilters: vi.fn(),
    setPathEndpoints: vi.fn(),
    setPersonLines: vi.fn(),
    setPersonMode: vi.fn(),
    setTreeOptions: vi.fn(),
    setTreeScope: vi.fn(),
    setView: vi.fn(),
  };
}

function makeDirectPath({
  edge = {},
  to = CIRI,
}: DirectPathOptions = {}): CharacterRelationshipPathView {
  return {
    edges: [makeRelationshipGraphEdge({ source: GERALT.id, target: to.id, ...edge })],
    found: true,
    fromId: GERALT.id,
    nodes: [GERALT, to].map(({ id, name }) => makeRelationshipGraphNode({ id, name })),
    searchLimited: false,
    toId: to.id,
  };
}

function makeSummary(totalVisibleCharacters: number) {
  return makeBookCharacterSummary({ bookId: BOOK.id, top: [], totalVisibleCharacters });
}

function pathRequests(): URL[] {
  return requestsTo(API.path);
}

function pathRow(index: number): HTMLElement {
  const row = within(sequence()).getAllByRole("listitem")[index];
  if (row === undefined) throw new Error(`The path shows no row ${index}`);
  return row;
}

async function releaseLate(answer: DeferredResponse, body: unknown) {
  await act(async () => {
    answer.release(json(body));
    await new Promise((resolve) => setTimeout(resolve, LATE_ANSWER_SETTLE_MS));
  });
}

function renderExplorer(options: ExplorerOptions) {
  return renderWithProviders(explorerFor(options));
}

function requestedPairs() {
  return pathRequests().map(({ searchParams }) => ({
    from: searchParams.get("fromId"),
    to: searchParams.get("toId"),
  }));
}

function requestsTo(pathname: string): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname);
}

function resultGroup(): HTMLElement {
  return screen.getByRole("group", { name: copy.path.resultLabel });
}

function runButton(): HTMLElement {
  return screen.getByRole("button", { name: copy.path.run });
}

function sequence(): HTMLElement {
  return screen.getByRole("list", { name: copy.path.sequence });
}

function serve(overrides: Partial<Routes> = {}) {
  const routes = { ...DEFAULT_ROUTES, ...overrides };
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    const route = `${init?.method ?? "GET"} ${url.pathname}`;
    const character = CAST.find((member) => route === `GET ${API.character(member.id)}`);
    if (character !== undefined) return routes.character(character);
    switch (route) {
      case `GET ${API.path}`:
        return routes.path(url);
      case `GET ${API.roster}`:
        return routes.roster(url);
      case `GET ${API.summary}`:
        return routes.summary();
      default:
        return Promise.reject(new Error(`unexpected fetch: ${route}`));
    }
  });
}

function serveDeferredPaths() {
  const answers = { ciri: deferredResponse(), yennefer: deferredResponse() };
  serve({
    path: (request) =>
      request.searchParams.get("toId") === YENNEFER.id
        ? answers.yennefer.promise
        : answers.ciri.promise,
  });
  return answers;
}

async function showDirectStep(edge: Partial<CharacterGraphEdgeView>): Promise<HTMLElement> {
  serve({ path: () => json(makeDirectPath({ edge })) });
  renderExplorer({ search: SEARCH.both });
  await findSequence();
  return pathRow(0);
}

function stepButton(index: number): HTMLElement {
  return within(sequence()).getByRole("button", {
    name: new RegExp(translate("path.step", { index })),
  });
}

function swapButton(): HTMLElement {
  return screen.getByRole("button", { name: copy.path.swap });
}

beforeEach(() => {
  fetchMock.mockReset();
  serve();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphPathExplorer focus on open", () => {
  it("focuses the first character field while both are empty", () => {
    renderExplorer({ search: {} });

    expect(field("from")).toHaveFocus();
  });

  it("focuses the second character field when only the first is chosen", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    await screen.findByText(GERALT.name);

    expect(field("to")).toHaveFocus();
  });

  it("focuses the first character field while it is empty", async () => {
    renderExplorer({ search: { to: CIRI.id } });

    await screen.findByText(CIRI.name);

    expect(field("from")).toHaveFocus();
  });

  it("focuses the title when both characters are chosen", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.notFound.title);

    expect(screen.getByRole("heading", { level: 1, name: copy.path.title })).toHaveFocus();
  });
});

describe("GraphPathExplorer header", () => {
  it.each([{ view: "network" }, { view: "person" }])(
    "shows one title and what the screen is for in the $view view",
    ({ view }) => {
      renderExplorer({ search: { view } });

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(copy.path.title);
      expect(screen.getByText(copy.path.lead)).toBeInTheDocument();
    },
  );

  it("goes back to the map from its button", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: {} });

    await userEvent.click(screen.getByRole("button", { name: copy.path.back }));

    expect(actions.closePath).toHaveBeenCalledOnce();
  });

  it("goes back to the map from the breadcrumb", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: {} });
    const breadcrumb = screen.getByRole("navigation", { name: copy.header.breadcrumb });

    await userEvent.click(within(breadcrumb).getByRole("button", { name: copy.header.title }));

    expect(actions.closePath).toHaveBeenCalledOnce();
  });
});

describe("GraphPathExplorer help", () => {
  it("opens beside the form and marks its button as expanded", async () => {
    renderExplorer({ search: {} });
    expect(helpButton()).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(helpButton());

    expect(
      await screen.findByRole("complementary", { name: copy.path.help.title }),
    ).toBeInTheDocument();
    expect(helpButton()).toHaveAttribute("aria-expanded", "true");
  });

  it("points its button at the help only while the help is open", async () => {
    renderExplorer({ search: {} });
    expect(helpButton()).not.toHaveAttribute("aria-controls");

    await userEvent.click(helpButton());
    const help = await screen.findByRole("complementary", { name: copy.path.help.title });
    expect(helpButton()).toHaveAttribute("aria-controls", help.id);

    await userEvent.click(helpButton());
    expect(helpButton()).not.toHaveAttribute("aria-controls");
  });

  it.each([
    { text: copy.path.help.steps.start.manual, view: "network" },
    { text: copy.path.help.steps.start.auto, view: "person" },
  ])("explains how the search starts in the $view view", async ({ text, view }) => {
    renderExplorer({ search: { view } });

    await userEvent.click(helpButton());

    const help = await screen.findByRole("complementary", { name: copy.path.help.title });
    expect(within(help).getByText(text)).toBeInTheDocument();
  });

  it("closes from its close button and returns the focus to the help button", async () => {
    renderExplorer({ search: {} });
    await userEvent.click(helpButton());
    const help = await screen.findByRole("complementary", { name: copy.path.help.title });

    await userEvent.click(within(help).getByRole("button", { name: copy.help.panel.close }));

    await waitFor(() => expect(helpButton()).toHaveFocus());
    expect(
      screen.queryByRole("complementary", { name: copy.path.help.title }),
    ).not.toBeInTheDocument();
  });

  it("closes on Escape and returns the focus to the help button", async () => {
    renderExplorer({ search: {} });
    await userEvent.click(helpButton());
    await screen.findByRole("complementary", { name: copy.path.help.title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(helpButton()).toHaveFocus());
    expect(
      screen.queryByRole("complementary", { name: copy.path.help.title }),
    ).not.toBeInTheDocument();
  });

  it("opens as a dialog where there is no room beside the form", async () => {
    renderExplorer({ isSplit: false, search: {} });

    await userEvent.click(helpButton());

    expect(await screen.findByRole("dialog", { name: copy.path.help.title })).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: copy.path.help.title }),
    ).not.toBeInTheDocument();
  });

  it("names the only close button of the dialog after the help", async () => {
    renderExplorer({ isSplit: false, search: {} });

    await userEvent.click(helpButton());

    const help = await screen.findByRole("dialog", { name: copy.path.help.title });
    expect(within(help).getByRole("button")).toHaveAccessibleName(copy.help.panel.close);
  });

  it("closes the dialog on Escape and returns the focus to the help button", async () => {
    renderExplorer({ isSplit: false, search: {} });
    await userEvent.click(helpButton());
    await screen.findByRole("dialog", { name: copy.path.help.title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(helpButton()).toHaveFocus());
    expect(screen.queryByRole("dialog", { name: copy.path.help.title })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer details beside the route", () => {
  beforeEach(() => {
    serve({ path: () => json(FOUND_PATH) });
  });

  it("opens the details of a character on the route", async () => {
    renderExplorer({ search: SEARCH.both });
    await findSequence();

    await userEvent.click(within(sequence()).getByRole("button", { name: YENNEFER.name }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
  });

  it("keeps the details closed when the route they came from was searched again", async () => {
    const answer = deferredResponse();
    serve({
      path: vi
        .fn<Routes["path"]>()
        .mockImplementationOnce(() => json(FOUND_PATH))
        .mockImplementation(() => answer.promise),
    });
    const view = renderExplorer({ search: SEARCH.both });
    await findSequence();
    await userEvent.click(within(sequence()).getByRole("button", { name: YENNEFER.name }));
    await screen.findByRole("complementary", { name: YENNEFER.name });
    expect(screen.getByRole("button", { name: copy.panel.close })).toHaveFocus();

    view.rerender(explorerFor({ search: { ...SEARCH.both, categories: "social" } }));
    await screen.findByText(copy.path.loading);
    await waitFor(() => expect(resultGroup()).toHaveFocus());
    answer.release(json(FOUND_PATH));
    await findSequence();

    expect(within(sequence()).getByText(YENNEFER.name)).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(resultGroup()).toHaveFocus();
  });

  it("opens as a dialog whose only close button is named after the details", async () => {
    renderExplorer({ isSplit: false, search: SEARCH.both });
    await findSequence();

    await userEvent.click(within(sequence()).getByRole("button", { name: YENNEFER.name }));

    const details = await screen.findByRole("dialog", { name: YENNEFER.name });
    expect(within(details).getByRole("button", { name: copy.panel.close })).toBeInTheDocument();
    expect(within(details).queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });

  it("replaces the details with the help", async () => {
    renderExplorer({ search: SEARCH.both });
    await findSequence();
    await userEvent.click(within(sequence()).getByRole("button", { name: YENNEFER.name }));
    await screen.findByRole("complementary", { name: YENNEFER.name });

    await userEvent.click(helpButton());

    expect(
      await screen.findByRole("complementary", { name: copy.path.help.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: YENNEFER.name })).not.toBeInTheDocument();
  });

  it("replaces the help with the details", async () => {
    renderExplorer({ search: SEARCH.both });
    await findSequence();
    await userEvent.click(helpButton());
    await screen.findByRole("complementary", { name: copy.path.help.title });

    await userEvent.click(within(sequence()).getByRole("button", { name: YENNEFER.name }));

    expect(await screen.findByRole("complementary", { name: YENNEFER.name })).toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: copy.path.help.title }),
    ).not.toBeInTheDocument();
    expect(helpButton()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("GraphPathExplorer active filters", () => {
  it.each<{ filter: string; search: Record<string, string> }>([
    { filter: "a category", search: { categories: "social" } },
    { filter: "a type", search: { types: "friend_of" } },
  ])("explains that $filter narrows every step", ({ search }) => {
    renderExplorer({ search });

    expect(screen.getByText(copy.path.filtered)).toBeInTheDocument();
  });

  it("offers a remove button for each active filter and a reset", () => {
    renderExplorer({ search: SEARCH.filters });

    const active = screen.getByRole("group", { name: filtersCopy.activeLabel });
    expect(
      within(active).getByRole("button", {
        name: translateFilters("removeFilter", { label: categoryNames.social }),
      }),
    ).toBeInTheDocument();
    expect(
      within(active).getByRole("button", {
        name: translateFilters("removeFilter", { label: typeNames.friend_of }),
      }),
    ).toBeInTheDocument();
    expect(within(active).getByRole("button", { name: filtersCopy.clearAll })).toBeInTheDocument();
  });

  it("removes only the chosen filter through the workspace actions", async () => {
    const setFilters = vi.fn();
    renderExplorer({ actions: { ...makeActions(), setFilters }, search: SEARCH.filters });

    await userEvent.click(
      screen.getByRole("button", {
        name: translateFilters("removeFilter", { label: categoryNames.social }),
      }),
    );

    expect(setFilters).toHaveBeenCalledExactlyOnceWith({ categories: [], types: ["friend_of"] });
  });

  it("resets the filters through the workspace actions", async () => {
    const resetFilters = vi.fn();
    renderExplorer({ actions: { ...makeActions(), resetFilters }, search: SEARCH.filters });

    await userEvent.click(screen.getByRole("button", { name: filtersCopy.clearAll }));

    expect(resetFilters).toHaveBeenCalledOnce();
  });

  it("shows neither the filter note nor the filter group without filters", () => {
    renderExplorer({ search: {} });

    expect(screen.queryByText(copy.path.filtered)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: filtersCopy.activeLabel })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer empty form", () => {
  it("invites the reader to choose two characters and sends no search", async () => {
    renderExplorer({ search: {} });

    await waitFor(() => expect(requestsTo(API.summary)).toHaveLength(1));
    expect(
      screen.getByRole("heading", { level: 2, name: copy.path.start.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.path.start.description)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(0);
  });

  it("decorates the invitation with an image that screen readers skip", () => {
    renderExplorer({ search: {} });

    const image = screen.getByRole("presentation");
    expect(image).toHaveAttribute("alt", "");
    expect(image).toHaveAttribute("src", expect.stringContaining("path-start.png"));
  });

  it("drops the invitation once one character is chosen", async () => {
    const view = renderExplorer({ search: {} });

    view.rerender(explorerFor({ search: { from: GERALT.id } }));
    await findClearButton("from");

    expect(screen.queryByText(copy.path.start.title)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.path.start.description)).not.toBeInTheDocument();
    expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer with one character", () => {
  it.each<{
    empty: GraphPathEndpointKey;
    filled: GraphPathEndpointKey;
    hint: string;
    view: string;
  }>([
    { empty: "to", filled: "from", hint: copy.path.hint.auto, view: "person" },
    { empty: "from", filled: "to", hint: copy.path.hint.auto, view: "person" },
    { empty: "to", filled: "from", hint: copy.path.hint.manual, view: "network" },
    { empty: "from", filled: "to", hint: copy.path.hint.manual, view: "network" },
  ])(
    "describes only the empty $empty field with the next step in the $view view",
    async ({ empty, filled, hint, view }) => {
      renderExplorer({ search: { [filled]: GERALT.id, view } });

      await findClearButton(filled);

      expect(field(empty)).toHaveAccessibleDescription(hint);
      expect(field(filled)).not.toHaveAccessibleDescription();
    },
  );
});

describe("GraphPathExplorer with one character that failed to load", () => {
  beforeEach(() => {
    serve({ character: failOnce(DEFAULT_ROUTES.character) });
  });

  it("says the character failed to load instead of the search", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.endpointError.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.path.endpointError.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.path.error.retry })).toBeInTheDocument();
    expect(screen.queryByText(copy.path.error.title)).not.toBeInTheDocument();
  });

  it("loads the character again from the retry button and asks for the second one", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.error.retry }));

    expect(await findClearButton("from")).toBeInTheDocument();
    expect(field("from")).toHaveTextContent(GERALT.name);
    expect(field("to")).toHaveAccessibleDescription(copy.path.hint.auto);
    expect(screen.queryByText(copy.path.endpointError.title)).not.toBeInTheDocument();
    expect(requestsTo(API.character(GERALT.id))).toHaveLength(2);
  });
});

describe("GraphPathExplorer clear buttons", () => {
  it.each<{
    cleared: GraphPathEndpointKey;
    left: Record<string, string>;
    next: Record<GraphPathEndpointKey, Nullable<string>>;
  }>([
    { cleared: "from", left: { to: CIRI.id }, next: { from: null, to: CIRI.id } },
    { cleared: "to", left: { from: GERALT.id }, next: { from: GERALT.id, to: null } },
  ])("clears only the $cleared field and focuses it", async ({ cleared, left, next }) => {
    const actions = makeActions();
    const view = renderExplorer({ actions, search: SEARCH.both });

    await userEvent.click(await findClearButton(cleared));
    view.rerender(explorerFor({ actions, search: left }));

    expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith(next);
    expect(field(cleared)).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: copy.path.clearField[cleared] }),
    ).not.toBeInTheDocument();
  });

  it("offers no clear button on an empty field", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    expect(await findClearButton("from")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.path.clearField.to })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer unavailable character", () => {
  beforeEach(() => {
    serve({
      character: (character) =>
        character.id === CIRI.id
          ? json({ message: "Character not found" }, 404)
          : DEFAULT_ROUTES.character(character),
    });
  });

  it("says the character is unavailable and sends no search", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(copy.path.unavailable)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(0);
  });

  it.each<{
    next: Record<GraphPathEndpointKey, Nullable<string>>;
    search: Record<string, string>;
    unavailable: GraphPathEndpointKey;
    valid: GraphPathEndpointKey;
  }>([
    {
      next: { from: null, to: GERALT.id },
      search: SEARCH.swapped,
      unavailable: "from",
      valid: "to",
    },
    {
      next: { from: GERALT.id, to: null },
      search: SEARCH.both,
      unavailable: "to",
      valid: "from",
    },
  ])(
    "clears only the unavailable $unavailable field and focuses it",
    async ({ next, search, unavailable, valid }) => {
      const actions = makeActions();
      renderExplorer({ actions, search });
      await findClearButton(valid);

      await userEvent.click(await screen.findByRole("button", { name: copy.path.clear }));

      expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith(next);
      expect(field(unavailable)).toHaveFocus();
    },
  );

  it("clears both fields and focuses the first one when neither character is available", async () => {
    serve({ character: () => json({ message: "Character not found" }, 404) });
    const actions = makeActions();
    renderExplorer({ actions, search: SEARCH.both });
    await waitFor(() => expect(field("from")).toHaveAttribute("aria-invalid", "true"));
    await waitFor(() => expect(field("to")).toHaveAttribute("aria-invalid", "true"));

    await userEvent.click(screen.getByRole("button", { name: copy.path.clear }));

    expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith({ from: null, to: null });
    expect(field("from")).toHaveFocus();
  });

  it("keeps the swap disabled", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.unavailable);
    await findClearButton("from");

    expect(swapButton()).toBeDisabled();
  });
});

describe("GraphPathExplorer swap", () => {
  it("stays disabled while only one character is chosen", async () => {
    renderExplorer({ search: { from: GERALT.id } });

    await findClearButton("from");

    expect(swapButton()).toBeDisabled();
  });

  it("stays disabled while the same character is chosen twice", async () => {
    renderExplorer({ search: { from: GERALT.id, to: GERALT.id } });

    await findClearButton("from");
    await findClearButton("to");

    expect(swapButton()).toBeDisabled();
  });

  it("swaps a valid pair through the workspace actions", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: SEARCH.both });
    await waitFor(() => expect(swapButton()).toBeEnabled());

    await userEvent.click(swapButton());

    expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith(SEARCH.swapped);
  });

  it("searches the swapped pair at once in the person view", async () => {
    const view = renderExplorer({ search: SEARCH.both });
    await screen.findByText(copy.path.notFound.title);

    await userEvent.click(swapButton());
    view.rerender(explorerFor({ search: SEARCH.swapped }));

    await waitFor(() => expect(requestedPairs()).toEqual([SEARCH.both, SEARCH.swapped]));
  });

  it("searches the swapped pair only after the run in the network view", async () => {
    const view = renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.notFound.title);

    await userEvent.click(swapButton());
    view.rerender(explorerFor({ search: { ...SEARCH.network, ...SEARCH.swapped } }));
    await waitFor(() => expect(runButton()).toBeEnabled());
    expect(requestedPairs()).toEqual([SEARCH.both]);
    await userEvent.click(runButton());

    await waitFor(() => expect(requestedPairs()).toEqual([SEARCH.both, SEARCH.swapped]));
  });
});

describe("GraphPathExplorer character list", () => {
  it("leaves out the character chosen in the other field", async () => {
    renderExplorer({ search: { from: GERALT.id } });
    await findClearButton("from");

    await userEvent.click(field("to"));

    const options = await screen.findByRole("listbox", { name: picker.results });
    expect(await within(options).findByText(CIRI.name)).toBeInTheDocument();
    expect(within(options).getByText(YENNEFER.name)).toBeInTheDocument();
    expect(within(options).queryByText(GERALT.name)).not.toBeInTheDocument();
  });

  it("suggests another name without taking the typed one away when nobody matches", async () => {
    serve({
      roster: (request) =>
        request.searchParams.has("search")
          ? json(makeCharacterPage([]))
          : DEFAULT_ROUTES.roster(request),
    });
    renderExplorer({ search: {} });
    await userEvent.click(field("to"));
    const search = await screen.findByRole("combobox", { name: picker.search });

    await userEvent.type(search, UNKNOWN_NAME);
    await screen.findByText(picker.empty);

    const status = screen.getByRole("status");
    expect(within(status).getByText(picker.empty)).toBeInTheDocument();
    expect(within(status).getByText(copy.path.noMatchesHint)).toBeInTheDocument();
    expect(search).toHaveValue(UNKNOWN_NAME);
    expect(search).toHaveFocus();
  });
});

describe("GraphPathExplorer too few characters", () => {
  it("replaces the form with a link to the characters of the book", async () => {
    serve({ summary: () => json(makeSummary(1)) });
    renderExplorer({ search: {} });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.tooFew.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: copy.path.tooFew.link })).toHaveAttribute(
      "href",
      `/books/${BOOK.id}?tab=characters&charactersView=list`,
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("keeps the form until the number of characters is known", async () => {
    const summary = deferredResponse();
    serve({ summary: () => summary.promise });
    renderExplorer({ search: {} });

    await waitFor(() => expect(requestsTo(API.summary)).toHaveLength(1));
    expect(field("from")).toBeInTheDocument();
    expect(field("to")).toBeInTheDocument();
    summary.release(json(makeSummary(1)));

    expect(await screen.findByText(copy.path.tooFew.title)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("keeps the form while a remembered count of one character is checked again and grows", async () => {
    serve({ summary: () => json(makeSummary(1)) });
    const { queryClient, unmount } = renderExplorer({ search: {} });
    await screen.findByText(copy.path.tooFew.title);
    const recount = deferredResponse();
    serve({ summary: () => recount.promise });

    unmount();
    renderWithProviders(explorerFor({ search: {} }), { queryClient });

    await waitFor(() => expect(requestsTo(API.summary)).toHaveLength(2));
    expect(field("from")).toBeInTheDocument();
    expect(screen.queryByText(copy.path.tooFew.title)).not.toBeInTheDocument();
    await releaseLate(recount, makeSummary(3));
    expect(field("from")).toBeInTheDocument();
    expect(screen.queryByText(copy.path.tooFew.title)).not.toBeInTheDocument();
  });

  it("moves the focus from the removed form to the title", async () => {
    serve({ summary: () => json(makeSummary(1)) });
    renderExplorer({ search: {} });
    expect(field("from")).toHaveFocus();

    await screen.findByText(copy.path.tooFew.title);

    expect(screen.getByRole("heading", { level: 1, name: copy.path.title })).toHaveFocus();
  });

  it("counts no characters once both are chosen", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.notFound.title);

    expect(requestsTo(API.summary)).toHaveLength(0);
  });
});

describe("GraphPathExplorer search in progress", () => {
  it("keeps both names in the form and shows no result yet", async () => {
    const answer = deferredResponse();
    serve({ path: () => answer.promise });
    renderExplorer({ search: SEARCH.both });

    await waitFor(() => expect(pathRequests()).toHaveLength(1));

    expect(screen.getByText(copy.path.loading)).toBeInTheDocument();
    expect(field("from")).toHaveTextContent(GERALT.name);
    expect(field("to")).toHaveTextContent(CIRI.name);
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer live status", () => {
  it("announces the found path in the live region that announced the search", async () => {
    const answer = deferredResponse();
    serve({ path: () => answer.promise });
    renderExplorer({ search: SEARCH.both });
    await waitFor(() => expect(pathRequests()).toHaveLength(1));
    const liveRegion = within(resultGroup()).getByText(
      (_, element) => element?.getAttribute("aria-live") === "polite",
    );
    expect(within(liveRegion).getByText(copy.path.loading)).toBeInTheDocument();

    answer.release(json(FOUND_PATH));

    expect(await within(liveRegion).findByText(copy.path.found.title)).toBeInTheDocument();
    expect(within(liveRegion).queryByText(copy.path.loading)).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer changed reading progress", () => {
  it("drops the path found for the previous progress until the new answer arrives", async () => {
    serve({ path: () => json(FOUND_PATH) });
    const view = renderExplorer({ search: SEARCH.both });
    await findSequence();
    const answer = deferredResponse();
    serve({ path: () => answer.promise });

    view.rerender(explorerFor({ reader: { ...READER, currentPage: 200 }, search: SEARCH.both }));
    await waitFor(() => expect(pathRequests()).toHaveLength(2));

    expect(screen.getByText(copy.path.loading)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
    answer.release(json(makeDirectPath()));
    expect(await screen.findByText(copy.path.found.direct)).toBeInTheDocument();
  });
});

describe("GraphPathExplorer late answers", () => {
  it("keeps the result of the current pair when the previous answer arrives late", async () => {
    const answers = serveDeferredPaths();
    const view = renderExplorer({ search: SEARCH.both });
    await waitFor(() => expect(pathRequests()).toHaveLength(1));

    view.rerender(explorerFor({ search: { from: GERALT.id, to: YENNEFER.id } }));
    await waitFor(() => expect(pathRequests()).toHaveLength(2));
    answers.yennefer.release(json(makeDirectPath({ to: YENNEFER })));
    await findSequence();
    await releaseLate(answers.ciri, makeDirectPath({ to: CIRI }));

    expect(within(sequence()).getByText(YENNEFER.name)).toBeInTheDocument();
    expect(within(sequence()).queryByText(CIRI.name)).not.toBeInTheDocument();
  });

  it("shows nothing of the previous pair while the current one is searched", async () => {
    const answers = serveDeferredPaths();
    const view = renderExplorer({ search: SEARCH.both });
    await waitFor(() => expect(pathRequests()).toHaveLength(1));

    view.rerender(explorerFor({ search: { from: GERALT.id, to: YENNEFER.id } }));
    await waitFor(() => expect(pathRequests()).toHaveLength(2));
    await releaseLate(answers.ciri, makeDirectPath({ to: CIRI }));

    expect(screen.getByText(copy.path.loading)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
  });

  it("shows no result once a field is cleared before the answer", async () => {
    const answers = serveDeferredPaths();
    const view = renderExplorer({ search: SEARCH.both });
    await waitFor(() => expect(pathRequests()).toHaveLength(1));

    view.rerender(explorerFor({ search: { from: GERALT.id } }));
    await releaseLate(answers.ciri, makeDirectPath({ to: CIRI }));

    expect(screen.getByText(copy.path.hint.auto)).toBeInTheDocument();
    expect(screen.queryByText(copy.path.loading)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.path.found.direct)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer direct path", () => {
  it("names the link direct without counting the steps", async () => {
    serve({ path: () => json(makeDirectPath()) });
    renderExplorer({ search: SEARCH.both });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.found.direct }),
    ).toBeInTheDocument();
    expect(screen.queryByText(translate("path.found.count", { count: 1 }))).not.toBeInTheDocument();
    expect(screen.queryByText(copy.path.found.title)).not.toBeInTheDocument();
  });

  it("shows two characters and one step between them", async () => {
    serve({ path: () => json(makeDirectPath()) });
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(within(sequence()).getAllByRole("listitem")).toHaveLength(2);
    expect(within(pathRow(0)).getByText(GERALT.name)).toBeInTheDocument();
    expect(within(pathRow(0)).getByText(translate("path.step", { index: 1 }))).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(CIRI.name)).toBeInTheDocument();
    expect(
      within(sequence()).queryByText(translate("path.step", { index: 2 })),
    ).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer found path", () => {
  beforeEach(() => {
    serve({ path: () => json(FOUND_PATH) });
  });

  it("states how many steps the found path takes", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.found.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(translate("path.found.count", { count: 2 }))).toBeInTheDocument();
  });

  it("lists every participant in the route order", async () => {
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(within(sequence()).getAllByRole("listitem")).toHaveLength(3);
    expect(within(pathRow(0)).getByText(GERALT.name)).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(YENNEFER.name)).toBeInTheDocument();
    expect(within(pathRow(2)).getByText(CIRI.name)).toBeInTheDocument();
  });

  it.each(CAST)("shows $name on the route once", async ({ name }) => {
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(within(sequence()).getAllByText(name)).toHaveLength(1);
  });

  it("labels each step with its number and its relationship type", async () => {
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(within(pathRow(0)).getByText(translate("path.step", { index: 1 }))).toBeInTheDocument();
    expect(within(pathRow(0)).getByText(typeNames.protector_of)).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(translate("path.step", { index: 2 }))).toBeInTheDocument();
    expect(within(pathRow(1)).getByText(typeNames.mentor_of)).toBeInTheDocument();
    expect(
      within(pathRow(2)).queryByText(translate("path.step", { index: 3 })),
    ).not.toBeInTheDocument();
  });

  it("names the real direction only of the step that runs against the route", async () => {
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(within(pathRow(0)).getByText(forward(YENNEFER, GERALT))).toBeInTheDocument();
    expect(within(pathRow(1)).queryByText(DIRECTION_TEXT)).not.toBeInTheDocument();
  });

  it("speaks the real direction of the step that runs against the route instead of its arrow", async () => {
    renderExplorer({ search: SEARCH.both });

    await findSequence();

    expect(stepButton(1)).toHaveAccessibleName(expect.stringContaining(actual(YENNEFER, GERALT)));
    expect(stepButton(1)).not.toHaveAccessibleName(
      expect.stringContaining(forward(YENNEFER, GERALT)),
    );
  });

  it("keeps the focus on a step when a refetch changes only its caption", async () => {
    serve({
      path: vi
        .fn<Routes["path"]>()
        .mockImplementationOnce(() => json(makeDirectPath({ edge: { sourceLabel: "мати" } })))
        .mockImplementation(() => json(makeDirectPath({ edge: { sourceLabel: "мачуха" } }))),
    });
    const { queryClient } = renderExplorer({ search: SEARCH.both });
    await findSequence();
    const step = stepButton(1);
    act(() => step.focus());

    await act(() => queryClient.invalidateQueries());

    expect(await within(step).findByText("мачуха")).toBeInTheDocument();
    expect(stepButton(1)).toBe(step);
    expect(step).toHaveFocus();
  });
});

describe("GraphPathExplorer step captions", () => {
  it("shows who the previous character is to the next one", async () => {
    const step = await showDirectStep({ sourceLabel: "мати", targetLabel: "донька" });

    expect(within(step).getByText("мати")).toBeInTheDocument();
    expect(within(step).queryByText("донька")).not.toBeInTheDocument();
    expect(within(step).queryByText(DIRECTION_TEXT)).not.toBeInTheDocument();
  });

  it("falls back to the type and the real direction of a reversed link with no role", async () => {
    const step = await showDirectStep({
      source: CIRI.id,
      sourceLabel: "наставниця",
      target: GERALT.id,
      targetLabel: null,
      type: "mentor_of",
    });

    expect(within(step).getByText(typeNames.mentor_of)).toBeInTheDocument();
    expect(within(step).getByText(forward(CIRI, GERALT))).toBeInTheDocument();
    expect(within(step).queryByText("наставниця")).not.toBeInTheDocument();
  });

  it("shows the role of the previous character of a reversed link", async () => {
    const step = await showDirectStep({
      source: CIRI.id,
      sourceLabel: "наставниця",
      target: GERALT.id,
      targetLabel: "вихованець",
      type: "mentor_of",
    });

    expect(within(step).getByText("вихованець")).toBeInTheDocument();
    expect(within(step).queryByText("наставниця")).not.toBeInTheDocument();
    expect(within(step).queryByText(DIRECTION_TEXT)).not.toBeInTheDocument();
  });

  it("marks a symmetric link as mutual", async () => {
    const step = await showDirectStep({
      category: "social",
      directionality: "symmetric",
      type: "friend_of",
    });

    expect(within(step).getByText(typeNames.friend_of)).toBeInTheDocument();
    expect(within(step).getByText(copy.path.direction.symmetric)).toBeInTheDocument();
  });

  it("reveals neither the type nor the direction of a hidden link", async () => {
    const step = await showDirectStep({
      category: null,
      directionality: null,
      type: null,
      typeHidden: true,
    });

    expect(within(step).getByText(copy.connection.hidden)).toBeInTheDocument();
    expect(within(step).getByText(copy.path.direction.unknown)).toBeInTheDocument();
  });
});

describe("GraphPathExplorer without a route", () => {
  it("says no readable route connects the two characters", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.notFound.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.path.notFound.description)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
  });

  it("decorates the answer with an image that screen readers skip", async () => {
    renderExplorer({ search: SEARCH.both });

    const image = await screen.findByRole("presentation");
    expect(image).toHaveAttribute("alt", "");
    expect(image).toHaveAttribute("src", expect.stringContaining("path-not-found.png"));
  });

  it("keeps both characters in the form", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.notFound.title);

    expect(field("from")).toHaveTextContent(GERALT.name);
    expect(field("to")).toHaveTextContent(CIRI.name);
  });
});

describe("GraphPathExplorer failed search", () => {
  it("says the search failed and offers a retry", async () => {
    serve({ path: failOnce(() => json(NO_PATH)) });
    renderExplorer({ search: SEARCH.both });

    expect(
      await screen.findByRole("heading", { level: 2, name: copy.path.error.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.path.error.description)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.path.error.retry })).toBeInTheDocument();
  });

  it("searches the path again from the retry button", async () => {
    serve({ path: failOnce(() => json(NO_PATH)) });
    renderExplorer({ search: SEARCH.both });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.error.retry }));

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(2);
  });

  it("searches only once more for a double click on the retry button", async () => {
    const answer = deferredResponse();
    serve({
      path: vi
        .fn<Routes["path"]>()
        .mockImplementationOnce(() => json(FOUND_PATH))
        .mockImplementationOnce(() => json({ message: "Request failed" }, 400))
        .mockImplementation(() => answer.promise),
    });
    const { queryClient } = renderExplorer({ search: SEARCH.both });
    await findSequence();
    await act(() => queryClient.invalidateQueries());
    const retry = await screen.findByRole("button", { name: copy.path.error.retry });
    expect(pathRequests()).toHaveLength(2);

    await userEvent.setup({ delay: null }).dblClick(retry);
    answer.release(json(NO_PATH));

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(3);
  });

  it("shows the search in progress instead of the retry button while it runs again", async () => {
    const answer = deferredResponse();
    serve({ path: failOnce(() => answer.promise) });
    renderExplorer({ search: SEARCH.both });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.error.retry }));

    expect(await screen.findByText(copy.path.loading)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.path.error.retry })).not.toBeInTheDocument();
    expect(pathRequests()).toHaveLength(2);
  });

  it("moves the focus from the retry button to the result", async () => {
    const answer = deferredResponse();
    serve({ path: failOnce(() => answer.promise) });
    renderExplorer({ search: SEARCH.both });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.error.retry }));

    expect(resultGroup()).toHaveFocus();
  });

  it("keeps the focus on the screen while and after the search runs again", async () => {
    const answer = deferredResponse();
    serve({ path: failOnce(() => answer.promise) });
    renderExplorer({ search: SEARCH.both });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.error.retry }));
    await screen.findByText(copy.path.loading);
    expect(document.body).not.toHaveFocus();
    answer.release(json(NO_PATH));
    await screen.findByText(copy.path.notFound.title);

    expect(document.body).not.toHaveFocus();
  });
});

describe("GraphPathExplorer in the person view", () => {
  it("searches the path at once with no run button", async () => {
    renderExplorer({ search: SEARCH.both });

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: copy.path.run })).not.toBeInTheDocument();
  });
});

describe("GraphPathExplorer form in the network view", () => {
  it("offers two fields and a swap between them", () => {
    renderExplorer({ search: SEARCH.network });

    expect(field("from")).toBeInTheDocument();
    expect(field("to")).toBeInTheDocument();
    expect(swapButton()).toBeInTheDocument();
  });

  it("keeps the run disabled and explains the first step while the form is empty", () => {
    renderExplorer({ search: SEARCH.network });

    expect(runButton()).toBeDisabled();
    expect(runButton()).toHaveAccessibleDescription(copy.path.start.description);
  });

  it("keeps the run disabled while only one character is chosen", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });

    await screen.findByText(GERALT.name);

    expect(runButton()).toBeDisabled();
    expect(runButton()).toHaveAccessibleDescription(copy.path.hint.manual);
  });

  it("keeps the run disabled and says why when the same character is chosen twice", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id, to: GERALT.id } });

    expect(await screen.findByText(copy.path.same)).toBeInTheDocument();
    await findClearButton("to");
    expect(runButton()).toBeDisabled();
    expect(runButton()).toHaveAccessibleDescription(copy.path.same);
    expect(pathRequests()).toHaveLength(0);
  });

  it("sends no path request for a chosen pair until the run is pressed", async () => {
    const view = renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });
    await screen.findByText(GERALT.name);

    view.rerender(explorerFor({ search: { ...SEARCH.network, ...SEARCH.both } }));
    await screen.findByText(CIRI.name);
    await waitFor(() => expect(runButton()).toBeEnabled());

    expect(pathRequests()).toHaveLength(0);
    await userEvent.click(runButton());

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });

  it("searches again when the run is pressed after a failed search", async () => {
    serve({ path: failOnce(() => json(NO_PATH)) });
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.error.title);

    await userEvent.click(runButton());

    expect(await screen.findByText(copy.path.notFound.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(2);
  });
});

describe("GraphPathExplorer result in the network view", () => {
  beforeEach(() => {
    serve({ path: () => json(FOUND_PATH) });
  });

  it("shows the result of a link that comes with both characters without a press", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(await screen.findByText(copy.path.found.title)).toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });

  it("sums a three character path up as two links", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(
      await screen.findByText(translate("path.found.count", { count: 2 })),
    ).toBeInTheDocument();
  });

  it("offers to change the characters and to go back to the map under the result", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    await screen.findByText(copy.path.found.title);

    expect(screen.getByRole("button", { name: copy.path.result.change })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.path.result.back })).toBeInTheDocument();
  });

  it("goes back to the map from the result", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: { ...SEARCH.network, ...SEARCH.both } });

    await userEvent.click(await screen.findByRole("button", { name: copy.path.result.back }));

    expect(actions.closePath).toHaveBeenCalledOnce();
  });

  it("leaves the result actions out before the run", async () => {
    renderExplorer({ search: { ...SEARCH.network, from: GERALT.id } });

    await screen.findByText(GERALT.name);

    expect(screen.queryByRole("button", { name: copy.path.result.change })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.path.result.back })).not.toBeInTheDocument();
  });

  it("leaves the result actions out of the person view", async () => {
    renderExplorer({ search: SEARCH.both });

    await screen.findByText(copy.path.found.title);

    expect(screen.queryByRole("button", { name: copy.path.result.change })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.path.result.back })).not.toBeInTheDocument();
  });

  it("drops the result once the characters are swapped", async () => {
    const actions = makeActions();
    renderExplorer({ actions, search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.found.title);

    await userEvent.click(swapButton());

    expect(screen.queryByText(copy.path.found.title)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: copy.path.sequence })).not.toBeInTheDocument();
    expect(actions.setPathEndpoints).toHaveBeenCalledExactlyOnceWith({
      from: CIRI.id,
      to: GERALT.id,
    });
  });

  it("drops the result and sends no new request once an endpoint changes", async () => {
    const view = renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.found.title);

    view.rerender(explorerFor({ search: { ...SEARCH.network, from: GERALT.id, to: YENNEFER.id } }));
    await screen.findByText(YENNEFER.name);

    expect(screen.queryByText(copy.path.found.title)).not.toBeInTheDocument();
    expect(pathRequests()).toHaveLength(1);
  });

  it("drops the result and moves the focus to the first field to change the characters", async () => {
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });
    await screen.findByText(copy.path.found.title);

    await userEvent.click(screen.getByRole("button", { name: copy.path.result.change }));

    expect(screen.queryByText(copy.path.found.title)).not.toBeInTheDocument();
    expect(field("from")).toHaveFocus();
  });
});

describe("GraphPathExplorer unfinished search in the network view", () => {
  it("says the search stopped at its limit instead of claiming no link exists", async () => {
    serve({ path: () => json({ ...NO_PATH, searchLimited: true }) });
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(await screen.findByText(copy.path.limited)).toBeInTheDocument();
    expect(screen.queryByText(copy.path.notFound.title)).not.toBeInTheDocument();
  });

  it("says the search may be unfinished instead of claiming no link exists", async () => {
    serve({ path: () => json({ ...NO_PATH, searchLimited: undefined }) });
    renderExplorer({ search: { ...SEARCH.network, ...SEARCH.both } });

    expect(await screen.findByText(copy.path.unknown)).toBeInTheDocument();
    expect(screen.queryByText(copy.path.notFound.title)).not.toBeInTheDocument();
  });
});
