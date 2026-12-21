import "@testing-library/jest-dom/vitest";

import type {
  BookCharacterRosterItem,
  BookView,
  CharacterRelationshipListItemView,
  Nullable,
} from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import {
  makeCharacterPage,
  makeEditableRelationship,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipGraph,
  makeRelationshipListItem,
  makeRelationshipPage,
  makeRelationshipParticipant,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "@/features/character-relationships/model/relationships.fixtures";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { characterKeys } from "../api/character-keys";
import {
  makeBookCharacterSummary,
  makeCharacterDetails,
  makeUnlinkPreview,
} from "../model/characters.fixtures";
import { BookCharactersPanel } from "./book-characters-panel";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: navigation.replace }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

type BookServer = {
  charactersAheadOfReader: number;
  relationships: CharacterRelationshipListItemView[];
  roster: BookCharacterRosterItem[];
};

type PanelRender = {
  book?: BookView;
  onUrlUpdate?: OnUrlUpdateFunction;
  search?: string;
};

const characters = messages.characters;
const copy = messages.relationships;
const editor = copy.editor;
const viewModes = characters.viewModes;

const { book: BOOK, ciri: CIRI, geralt: GERALT } = RELATIONSHIP_FIXTURE;

const READING_BOOK = makeBookView({
  id: BOOK.id,
  readingProgress: {
    abandonedAt: null,
    currentPage: 120,
    finishedAt: null,
    impression: null,
    lastProgressUpdateAt: null,
    note: null,
    pausedAt: null,
    rating: null,
    startedAt: null,
  },
  readingStatus: "reading",
  title: BOOK.title,
});

const FINISHED_BOOK = makeBookView({
  id: BOOK.id,
  readingStatus: "finished",
  title: BOOK.title,
});

const API = {
  details: `/api/character-relationships/${RELATIONSHIP_FIXTURE.relationshipId}`,
  duplicates: "/api/characters/duplicate-candidates",
  editable: `/api/character-relationships/${RELATIONSHIP_FIXTURE.relationshipId}/edit`,
  graph: `/api/books/${BOOK.id}/character-graph`,
  layout: "/api/character-graph-layouts",
  relationships: "/api/character-relationships",
  roster: `/api/books/${BOOK.id}/characters`,
  suggestions: `/api/books/${BOOK.id}/character-suggestions`,
  summary: `/api/books/${BOOK.id}/character-summary`,
} as const;

const RELATIONSHIP = makeRelationshipListItem();

const REVERSE_RELATIONSHIP = makeRelationshipListItem({
  relationship: makeRelationshipEdge({
    id: "rel-reverse",
    source: makeRelationshipParticipant(CIRI),
    target: makeRelationshipParticipant(GERALT),
  }),
});

const RELATIONSHIPS_SEARCH = "?tab=characters&charactersView=relationships";

const RETRY_LABELS = [messages.common.retry, characters.states.retry, copy.list.error.retry];

const ROSTER = {
  ciri: makeRosterCharacter(CIRI),
  geralt: makeRosterCharacter(GERALT),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToSummary: (url: URL) => Promise<Response>;
let server: BookServer;

mockIntersectionObserver();

async function answerDeletion(answer: string) {
  const confirmation = await screen.findByRole("alertdialog", {
    name: copy.deleteDialog.confirmTitle,
  });
  await userEvent.click(within(confirmation).getByRole("button", { name: answer }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
}

function bookSummary(url: URL): Promise<Response> {
  const unseenCharacters = url.searchParams.has("contextBookId")
    ? 0
    : server.charactersAheadOfReader;
  return json(
    makeBookCharacterSummary({
      bookId: BOOK.id,
      totalVisibleCharacters: server.roster.length + unseenCharacters,
    }),
  );
}

function createBodies(): unknown[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    const url = new URL(String(input), "http://localhost");
    if (init?.method !== "POST" || url.pathname !== API.relationships) return [];
    const body: unknown = JSON.parse(String(init.body));
    return [body];
  });
}

function deleteRelationship(): Promise<Response> {
  const id = RELATIONSHIP_FIXTURE.relationshipId;
  seed({
    relationships: server.relationships.filter(({ relationship }) => relationship.id !== id),
  });
  return json({ bookStateCount: 1, id });
}

function endingWith(text: string): RegExp {
  return new RegExp(`${text}$`);
}

function failSummary(): Promise<Response> {
  return json({ message: "boom" }, 500);
}

async function findMode(name: string): Promise<HTMLElement> {
  const modes = await screen.findByRole("radiogroup", { name: viewModes.label });
  return within(modes).getByRole("radio", { name });
}

async function findSettledRetry({
  label = messages.common.retry,
  queryClient,
}: {
  label?: string;
  queryClient: QueryClient;
}): Promise<HTMLElement> {
  await screen.findByRole("button", { name: label });
  await settleRequests(queryClient);
  return screen.getByRole("button", { name: label });
}

function focusedElement(): Nullable<HTMLElement> {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

function getRequests(pathname: string): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? "GET") === "GET")
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname);
}

function holdSummary(): () => void {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  respondToSummary = async (url) => {
    await released;
    return bookSummary(url);
  };
  return release;
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function lastUrl(events: UrlUpdateEvent[]): URLSearchParams {
  const event = events.at(-1);
  if (event === undefined) throw new Error("no url update");
  return event.searchParams;
}

function openLabel(item: CharacterRelationshipListItemView): string {
  return copy.card.open
    .replace("{source}", item.relationship.source.name)
    .replace("{target}", item.relationship.target.name);
}

async function pickParticipant({ name, slot }: { name: string; slot: string }) {
  await userEvent.click(screen.getByRole("combobox", { name: slot }));
  await userEvent.click(await screen.findByRole("option", { name: endingWith(name) }));
}

async function pickType(type: string) {
  await userEvent.click(screen.getByRole("combobox", { name: editor.type.label }));
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(`^${type}`) }));
}

function queryMapLink() {
  return screen.queryByRole("link", { name: viewModes.openGraph });
}

function queryModes() {
  return screen.queryByRole("radiogroup", { name: viewModes.label });
}

function queryRetryButtons() {
  return screen.queryAllByRole("button", { name: (name) => RETRY_LABELS.includes(name) });
}

function relationshipScopeParams() {
  return getRequests(API.relationships).map((url) => ({
    contextBookId: url.searchParams.get("contextBookId"),
    scope: url.searchParams.get("scope"),
    scopeId: url.searchParams.get("scopeId"),
  }));
}

function relationshipsMatching(url: URL): CharacterRelationshipListItemView[] {
  const categories = url.searchParams.getAll("categories");
  if (categories.length === 0) return server.relationships;
  return server.relationships.filter(({ relationship }) =>
    categories.some((category) => category === relationship.category),
  );
}

function renderPanel({
  book = READING_BOOK,
  onUrlUpdate,
  search = "?tab=characters",
}: PanelRender = {}) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <BookCharactersPanel book={book} />
    </NuqsTestingAdapter>,
  );
}

async function requestDeletionFromCardMenu() {
  const { source, target } = RELATIONSHIP.relationship;
  const menu = copy.card.actions.menu
    .replace("{source}", source.name)
    .replace("{target}", target.name);
  await userEvent.click(await screen.findByRole("button", { name: menu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.actions.delete }));
}

async function requestDeletionFromDetails() {
  await userEvent.click(await screen.findByRole("button", { name: openLabel(RELATIONSHIP) }));
  const details = await screen.findByRole("dialog", { name: copy.details.title });
  await userEvent.click(
    await within(details).findByRole("button", { name: copy.details.actions.delete }),
  );
}

function respond(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const route = `${init?.method ?? "GET"} ${url.pathname}`;
  if (route.startsWith(`DELETE ${API.roster}/`)) return unlinkFromBook(url);
  if (route.startsWith(`GET ${API.roster}/`) && route.endsWith("/facts")) {
    return json(makeCharacterPage([]));
  }
  if (route.startsWith(`GET ${API.roster}/`) && route.endsWith("/unlink-preview")) {
    return json(makeUnlinkPreview());
  }
  switch (route) {
    case `DELETE ${API.details}`:
      return deleteRelationship();
    case `GET ${API.details}`:
      return json(makeRelationshipDetails());
    case `GET ${API.duplicates}`:
      return json({ candidates: [] });
    case `GET ${API.editable}`:
      return json(makeEditableRelationship());
    case `GET ${API.graph}`:
      return json(makeRelationshipGraph({ edges: [] }));
    case `GET ${API.layout}`:
      return json({ message: "Layout not found" }, 404);
    case `GET ${API.relationships}`:
      return json(makeRelationshipPage(relationshipsMatching(url)));
    case `GET ${API.roster}`:
      return json(makeCharacterPage(rosterMatching(url)));
    case `GET ${API.suggestions}`:
      return json({ suggestions: [] });
    case `GET ${API.summary}`:
      return respondToSummary(url);
    case `POST ${API.relationships}`:
      return json(makeEditableRelationship(), 201);
    case `POST ${API.roster}`:
      seed({ roster: [...server.roster, ROSTER.ciri] });
      return json(makeCharacterDetails(CIRI), 201);
    default:
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

function rosterMatching(url: URL): BookCharacterRosterItem[] {
  const search = url.searchParams.get("search") ?? "";
  return server.roster.filter(({ name }) => name.includes(search));
}

function seed(overrides: Partial<BookServer>) {
  server = { ...server, ...overrides };
}

async function settleRequests(queryClient: QueryClient, heldRequests = 0) {
  await waitFor(() => expect(queryClient.isFetching()).toBe(heldRequests));
}

async function unlinkCharacter(name: string) {
  await screen.findByRole("heading", { name });
  const card = screen
    .getAllByRole("listitem")
    .find((item) => within(item).queryByRole("heading", { name }) !== null);
  if (card === undefined) throw new Error(`no card for ${name}`);
  await userEvent.click(within(card).getByRole("button", { name: characters.card.menu }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: characters.page.hub.books.actions.unlink }),
  );
  const confirmation = await screen.findByRole("alertdialog", {
    name: characters.unlink.confirmTitle,
  });
  expect(within(confirmation).getByText(new RegExp(`«${name}»`))).toBeInTheDocument();
  const confirm = within(confirmation).getByRole("button", {
    name: characters.unlink.confirmAction,
  });
  await waitFor(() => expect(confirm).toBeEnabled());
  await userEvent.click(confirm);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
}

function unlinkFromBook(url: URL): Promise<Response> {
  seed({
    roster: server.roster.filter(
      ({ characterId }) => url.pathname !== `${API.roster}/${characterId}`,
    ),
  });
  return Promise.resolve(new Response(null, { status: 204 }));
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  respondToSummary = bookSummary;
  server = {
    charactersAheadOfReader: 0,
    relationships: [RELATIONSHIP],
    roster: [ROSTER.geralt, ROSTER.ciri],
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(respond);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookCharactersPanel list mode", () => {
  it("opens on the book roster and asks for no relationships", async () => {
    renderPanel();

    expect(await screen.findByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    expect(await findMode(viewModes.list)).toBeChecked();
    expect(getRequests(API.relationships)).toEqual([]);
  });
});

describe("BookCharactersPanel unread book context", () => {
  const widerContext = messages.common.spoiler.widerContext;
  const UNREAD_BOOK = makeBookView({
    id: BOOK.id,
    readingStatus: "not_started",
    title: BOOK.title,
  });

  async function confirmWiderContext() {
    await userEvent.click(await screen.findByRole("button", { name: widerContext.confirm }));
    const consent = await screen.findByRole("alertdialog", { name: widerContext.title });
    await userEvent.click(within(consent).getByRole("button", { name: widerContext.confirm }));
  }

  it.each(["not_started", "want_to_read"] as const)(
    "M07 W35 keeps the roster of a %s book behind the wider-context question",
    async (readingStatus) => {
      renderPanel({ book: makeBookView({ id: BOOK.id, readingStatus, title: BOOK.title }) });

      expect(
        await screen.findByRole("heading", { name: widerContext.unavailable }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: widerContext.confirm })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: GERALT.name })).not.toBeInTheDocument();
      expect(getRequests(API.roster)).toEqual([]);
      expect(getRequests(API.summary)).toEqual([]);
    },
  );

  it("M07 W40 W41 names the book in the wider-context question and reads nothing yet", async () => {
    renderPanel({ book: UNREAD_BOOK });

    await userEvent.click(await screen.findByRole("button", { name: widerContext.confirm }));

    expect(await screen.findByRole("alertdialog", { name: widerContext.title })).toHaveTextContent(
      widerContext.description.replace("{book}", BOOK.title),
    );
    expect(getRequests(API.roster)).toEqual([]);
  });

  it("M07 W43 W48 reads the roster after consent and says whose context is open", async () => {
    renderPanel({ book: UNREAD_BOOK });

    await confirmWiderContext();

    expect(await screen.findByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.getByText(widerContext.active.replace("{book}", BOOK.title))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: widerContext.returnProtected })).toBeInTheDocument();
    expect(getRequests(API.roster).length).toBeGreaterThan(0);
  });

  it("M07 W48 takes the roster away and focuses the open-context button", async () => {
    renderPanel({ book: UNREAD_BOOK });
    await confirmWiderContext();
    await screen.findByRole("heading", { name: GERALT.name });

    await userEvent.click(screen.getByRole("button", { name: widerContext.returnProtected }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: widerContext.confirm })).toHaveFocus(),
    );
    expect(screen.queryByRole("heading", { name: GERALT.name })).not.toBeInTheDocument();
  });

  it("M07 shows the roster of a finished book without asking", async () => {
    renderPanel({ book: FINISHED_BOOK });

    expect(await screen.findByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: widerContext.unavailable }),
    ).not.toBeInTheDocument();
  });
});

describe("BookCharactersPanel relationships mode", () => {
  it("records the relationships mode in the URL and keeps the characters tab", async () => {
    const events: UrlUpdateEvent[] = [];
    renderPanel({ onUrlUpdate: (event) => events.push(event) });

    await userEvent.click(await findMode(viewModes.relationships));

    await waitFor(() => expect(lastUrl(events).get("charactersView")).toBe("relationships"));
    expect(lastUrl(events).get("tab")).toBe("characters");
  });

  it("lists the relationships of this book without a reading-context book", async () => {
    renderPanel();

    await userEvent.click(await findMode(viewModes.relationships));

    expect(
      await screen.findByRole("button", { name: openLabel(RELATIONSHIP) }),
    ).toBeInTheDocument();
    expect(relationshipScopeParams()).toEqual([
      { contextBookId: null, scope: "book", scopeId: BOOK.id },
    ]);
  });

  it("drops the mode from the URL when the reader goes back to the list", async () => {
    const events: UrlUpdateEvent[] = [];
    renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: "?tab=characters&charactersView=relationships",
    });
    await screen.findByRole("button", { name: openLabel(RELATIONSHIP) });

    await userEvent.click(await findMode(viewModes.list));

    await waitFor(() => expect(lastUrl(events).has("charactersView")).toBe(false));
    expect(lastUrl(events).get("tab")).toBe("characters");
  });

  it("resets every criterion in one replace update and keeps the sort and the relationships mode", async () => {
    const events: UrlUpdateEvent[] = [];
    renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: `${RELATIONSHIPS_SEARCH}&relQ=Цірі&relCat=family,romantic&relCanon=true&relSort=newest`,
    });
    await screen.findByRole("button", { name: openLabel(RELATIONSHIP) });
    const updatesBefore = events.length;

    const activeFilters = screen.getByRole("group", { name: messages.common.filters.activeLabel });
    await userEvent.click(
      within(activeFilters).getByRole("button", { name: messages.common.filters.clearAll }),
    );

    await waitFor(() => expect(lastUrl(events).has("relQ")).toBe(false));
    expect(events.slice(updatesBefore).map(({ options }) => options.history)).toEqual(["replace"]);
    expect(Object.fromEntries(lastUrl(events))).toEqual({
      charactersView: "relationships",
      relSort: "newest",
      tab: "characters",
    });
    expect(await findMode(viewModes.relationships)).toBeChecked();
  });

  it("creates a relationship pinned to this book without asking for a book", async () => {
    renderPanel({ search: "?tab=characters&charactersView=relationships" });

    await userEvent.click(await screen.findByRole("button", { name: copy.toolbar.create }));
    const dialog = await screen.findByRole("dialog", { name: editor.createTitle });
    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(copy.types.mentor_of);
    const roles = await within(dialog).findByRole("radiogroup", {
      name: editor.role.types.mentor_of.question,
    });
    await userEvent.click(within(roles).getByRole("radio", { name: GERALT.name }));
    const create = within(dialog).getByRole("button", { name: editor.actions.create });

    expect(within(dialog).getByText(BOOK.title)).toBeVisible();
    expect(
      within(dialog).queryByRole("combobox", { name: editor.book.label }),
    ).not.toBeInTheDocument();

    await userEvent.click(create);

    await waitFor(() => expect(createBodies()).toHaveLength(1));
    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ bookId: BOOK.id })],
      }),
    ]);
  });
});

describe("BookCharactersPanel relationship map entry", () => {
  const GRAPH_PATH = `/books/${BOOK.id}/characters/graph`;

  it("links to the relationship map page instead of embedding a graph", async () => {
    renderPanel();
    await screen.findByRole("heading", { name: GERALT.name });

    const modes = await screen.findByRole("radiogroup", { name: viewModes.label });

    expect(within(modes).queryByRole("radio", { name: viewModes.graph })).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toHaveAttribute(
      "href",
      GRAPH_PATH,
    );
    expect(getRequests(API.graph)).toEqual([]);
  });

  it("replaces the legacy graph deep link with the relationship map page", async () => {
    navigation.replace.mockClear();
    renderPanel({ search: "?tab=characters&charactersView=graph" });

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(GRAPH_PATH));
    expect(getRequests(API.graph)).toEqual([]);
  });

  it("follows the legacy graph deep link of a book with one character", async () => {
    navigation.replace.mockClear();
    seed({ relationships: [], roster: [ROSTER.geralt] });
    renderPanel({ search: "?tab=characters&charactersView=graph" });

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(GRAPH_PATH));
  });

  it("shows the list for the legacy graph deep link of a book without characters", async () => {
    const events: UrlUpdateEvent[] = [];
    navigation.replace.mockClear();
    seed({ relationships: [], roster: [] });
    renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: "?tab=characters&charactersView=graph",
    });

    expect(
      await screen.findByRole("heading", { name: characters.empty.readingScope.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(lastUrl(events).has("charactersView")).toBe(false));
    expect(lastUrl(events).get("tab")).toBe("characters");
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("keeps the map next to filters that leave no character in the list", async () => {
    renderPanel({ search: "?tab=characters&characterSearch=zzz" });
    await waitFor(() =>
      expect(getRequests(API.roster).map((url) => url.searchParams.get("search"))).toContain("zzz"),
    );

    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
  });

  it("takes the map away when the characters cannot be counted again", async () => {
    const { queryClient } = renderPanel();
    await screen.findByRole("link", { name: viewModes.openGraph });
    respondToSummary = () => json({ message: "boom" }, 500);

    await queryClient.invalidateQueries({ queryKey: characterKeys.bookSummaryScope(BOOK.id) });

    await waitFor(() => expect(queryMapLink()).not.toBeInTheDocument());
    expect(await findMode(viewModes.list)).toBeChecked();
  });

  it("follows the legacy graph deep link only once the characters are counted", async () => {
    const events: UrlUpdateEvent[] = [];
    const releaseSummary = holdSummary();
    const { queryClient } = renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: "?tab=characters&charactersView=graph",
    });
    await waitFor(() => expect(getRequests(API.summary)).not.toHaveLength(0));
    await settleRequests(queryClient, 1);

    expect(navigation.replace).not.toHaveBeenCalled();
    expect(events).toEqual([]);

    releaseSummary();

    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(GRAPH_PATH));
  });
});

describe("BookCharactersPanel without characters", () => {
  beforeEach(() => {
    seed({ relationships: [], roster: [] });
  });

  it("offers nothing but adding the first character", async () => {
    const { queryClient } = renderPanel();

    expect(
      await screen.findByRole("heading", { name: characters.empty.readingScope.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(getRequests(API.relationships)).not.toHaveLength(0));
    await settleRequests(queryClient);

    expect(queryModes()).not.toBeInTheDocument();
    expect(queryMapLink()).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: characters.empty.add })).toHaveLength(1);
  });

  it("opens the add dialog from the empty list", async () => {
    renderPanel();

    await userEvent.click(await screen.findByRole("button", { name: characters.empty.add }));

    expect(await screen.findByRole("dialog", { name: characters.add.title })).toBeInTheDocument();
  });

  it("drops the relationships mode from the URL and keeps the other params", async () => {
    const events: UrlUpdateEvent[] = [];
    renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: `${RELATIONSHIPS_SEARCH}&characterSort=name`,
    });

    expect(
      await screen.findByRole("heading", { name: characters.empty.readingScope.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(lastUrl(events).has("charactersView")).toBe(false));
    expect(lastUrl(events).get("tab")).toBe("characters");
    expect(lastUrl(events).get("characterSort")).toBe("name");
  });
});

describe("BookCharactersPanel relationships mode with one character", () => {
  const needsSecond = characters.needsSecond;

  beforeEach(() => {
    seed({ relationships: [], roster: [ROSTER.geralt] });
  });

  it("asks for a second character in a finished book instead of offering a relationship and keeps the map", async () => {
    const { queryClient } = renderPanel({ book: FINISHED_BOOK, search: RELATIONSHIPS_SEARCH });

    expect(await screen.findByRole("heading", { name: needsSecond.title })).toBeInTheDocument();
    await settleRequests(queryClient);

    expect(screen.getByText(needsSecond.description)).toBeInTheDocument();
    expect(await findMode(viewModes.relationships)).toBeChecked();
    expect(queryMapLink()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.toolbar.create })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
    ).not.toBeInTheDocument();
  });

  it("claims no missing character within the reading scope and offers a relationship", async () => {
    const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).toBeInTheDocument();
    await settleRequests(queryClient);

    expect(screen.getAllByRole("button", { name: copy.list.empty.create })).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: needsSecond.title })).not.toBeInTheDocument();
    expect(getRequests(API.summary).every((url) => url.searchParams.has("contextBookId"))).toBe(
      true,
    );
  });

  it("opens the add dialog from the relationships mode", async () => {
    renderPanel({ book: FINISHED_BOOK, search: RELATIONSHIPS_SEARCH });

    await userEvent.click(await screen.findByRole("button", { name: characters.empty.add }));

    expect(await screen.findByRole("dialog", { name: characters.add.title })).toBeInTheDocument();
  });

  it("offers a relationship next to the map once the second character is added", async () => {
    const { queryClient } = renderPanel({ book: FINISHED_BOOK, search: RELATIONSHIPS_SEARCH });
    await userEvent.click(await screen.findByRole("button", { name: characters.empty.add }));
    const dialog = await screen.findByRole("dialog", { name: characters.add.title });
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: characters.add.searchLabel }),
      CIRI.name,
    );
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: characters.add.createNew.replace("{name}", CIRI.name),
      }),
    );

    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: copy.list.empty.create })).toBeInTheDocument();
    expect(await findMode(viewModes.relationships)).toBeChecked();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await settleRequests(queryClient);
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});

describe("BookCharactersPanel hidden and absent characters within the reading scope", () => {
  async function readSurface({
    charactersAheadOfReader,
    heading,
    roster,
    search,
  }: {
    charactersAheadOfReader: number;
    heading: string;
    roster: BookCharacterRosterItem[];
    search: string;
  }) {
    seed({ charactersAheadOfReader, relationships: [], roster });
    const { container, queryClient, unmount } = renderPanel({ search });
    await screen.findByRole("heading", { name: heading });
    await settleRequests(queryClient);
    const surface = {
      buttons: screen.getAllByRole("button").map((button) => button.textContent),
      labels: screen.queryAllByLabelText(/./).map((element) => element.getAttribute("aria-label")),
      links: screen.queryAllByRole("link").map((link) => link.textContent),
      text: container.textContent,
    };
    unmount();
    return surface;
  }

  it.each([
    {
      heading: characters.empty.readingScope.title,
      mode: "list",
      roster: [],
      search: "?tab=characters",
    },
    {
      heading: copy.list.empty.readingScope.title,
      mode: "relationships",
      roster: [ROSTER.geralt],
      search: RELATIONSHIPS_SEARCH,
    },
  ])(
    "renders the same text, actions and labels in $mode mode whether characters are hidden or absent",
    async ({ heading, roster, search }) => {
      const absent = await readSurface({ charactersAheadOfReader: 0, heading, roster, search });
      const hidden = await readSurface({ charactersAheadOfReader: 2, heading, roster, search });

      expect(hidden).toEqual(absent);
    },
  );
});

describe("BookCharactersPanel relationships mode with two characters", () => {
  it("offers the map and a relationship within the reading scope", async () => {
    seed({ relationships: [] });
    renderPanel({ search: RELATIONSHIPS_SEARCH });

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.list.empty.create })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
  });

  it("counts the characters only within the reading position", async () => {
    const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });
    await screen.findByRole("button", { name: openLabel(RELATIONSHIP) });
    await screen.findByRole("link", { name: viewModes.openGraph });
    await settleRequests(queryClient);

    const contexts = getRequests(API.summary).map((url) => url.searchParams.get("contextBookId"));
    expect(new Set(contexts)).toEqual(new Set([BOOK.id]));
  });

  it("keeps the switcher and the map when the filters match nothing", async () => {
    renderPanel({ search: `${RELATIONSHIPS_SEARCH}&relCat=romantic` });

    expect(
      await screen.findByRole("heading", { name: copy.list.noResults.title }),
    ).toBeInTheDocument();
    expect(await findMode(viewModes.relationships)).toBeChecked();
    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
  });
});

describe("BookCharactersPanel relationships that outlived their characters", () => {
  const SHRUNKEN_ROSTERS = [
    { count: 0, mapLinks: 0, roster: [] },
    { count: 1, mapLinks: 1, roster: [ROSTER.geralt] },
  ];

  it.each(SHRUNKEN_ROSTERS)(
    "opens a recorded relationship with $count characters left",
    async ({ roster }) => {
      seed({ roster });
      renderPanel({ search: RELATIONSHIPS_SEARCH });

      await userEvent.click(await screen.findByRole("button", { name: openLabel(RELATIONSHIP) }));

      expect(await screen.findByRole("dialog", { name: copy.details.title })).toBeInTheDocument();
    },
  );

  it.each(SHRUNKEN_ROSTERS)(
    "keeps the switcher of a finished book without offering a new relationship with $count characters left",
    async ({ mapLinks, roster }) => {
      seed({ roster });
      const { queryClient } = renderPanel({ book: FINISHED_BOOK, search: RELATIONSHIPS_SEARCH });
      await screen.findByRole("button", { name: openLabel(RELATIONSHIP) });
      await settleRequests(queryClient);

      expect(await findMode(viewModes.relationships)).toBeChecked();
      expect(screen.queryByRole("button", { name: copy.toolbar.create })).not.toBeInTheDocument();
      expect(screen.queryAllByRole("link", { name: viewModes.openGraph })).toHaveLength(mapLinks);
    },
  );

  it("keeps the relationships mode when the filters hide every record of an empty book", async () => {
    seed({ roster: [] });
    renderPanel({ search: `${RELATIONSHIPS_SEARCH}&relCat=romantic` });

    expect(
      await screen.findByRole("heading", { name: copy.list.noResults.title }),
    ).toBeInTheDocument();
    expect(await findMode(viewModes.relationships)).toBeChecked();
  });
});

describe("BookCharactersPanel after an unlink", () => {
  it("keeps the map when one character is left", async () => {
    seed({ relationships: [] });
    const { queryClient } = renderPanel();
    await screen.findByRole("link", { name: viewModes.openGraph });

    await unlinkCharacter(CIRI.name);
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: CIRI.name })).not.toBeInTheDocument(),
    );
    await settleRequests(queryClient);

    expect(await findMode(viewModes.list)).toBeChecked();
    expect(queryMapLink()).toBeInTheDocument();
  });

  it("takes the switcher and the map away when no character is left", async () => {
    seed({ relationships: [], roster: [ROSTER.geralt] });
    renderPanel();
    await screen.findByRole("link", { name: viewModes.openGraph });

    await unlinkCharacter(GERALT.name);

    expect(
      await screen.findByRole("heading", { name: characters.empty.readingScope.title }),
    ).toBeInTheDocument();
    await waitFor(() => expect(queryModes()).not.toBeInTheDocument());
    expect(queryMapLink()).not.toBeInTheDocument();
  });

  it("moves focus to the add button of the empty list when no character is left", async () => {
    seed({ relationships: [], roster: [ROSTER.geralt] });
    renderPanel();

    await unlinkCharacter(GERALT.name);
    await screen.findByRole("heading", { name: characters.empty.readingScope.title });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: characters.empty.add })).toHaveFocus(),
    );
  });
});

describe("BookCharactersPanel after the last relationship of a book without characters is deleted", () => {
  it.each([
    { origin: "the details dialog", requestDeletion: requestDeletionFromDetails },
    { origin: "the card menu", requestDeletion: requestDeletionFromCardMenu },
  ])(
    "falls back to the empty list and keeps focus on it after a deletion from $origin",
    async ({ requestDeletion }) => {
      seed({ roster: [] });
      const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });

      await requestDeletion();
      await answerDeletion(copy.deleteDialog.confirmAction);
      const emptyTitle = await screen.findByRole("heading", {
        name: characters.empty.readingScope.title,
      });
      await settleRequests(queryClient);

      await waitFor(() => expect(document.body).not.toHaveFocus());
      expect(document.activeElement).toContainElement(emptyTitle);
    },
  );
});

describe("BookCharactersPanel relationship deletion that leaves relationships behind", () => {
  it("keeps the other card and puts focus on the panel after a deletion from the details dialog", async () => {
    seed({ relationships: [RELATIONSHIP, REVERSE_RELATIONSHIP] });
    const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });

    await requestDeletionFromDetails();
    await answerDeletion(copy.deleteDialog.confirmAction);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: openLabel(RELATIONSHIP) }),
      ).not.toBeInTheDocument(),
    );
    await settleRequests(queryClient);

    expect(
      screen.getByRole("button", { name: openLabel(REVERSE_RELATIONSHIP) }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
    expect(document.activeElement).toContainElement(
      screen.getByRole("radiogroup", { name: viewModes.label }),
    );
  });

  it("keeps focus in the panel when a deletion asked for in the card menu is cancelled", async () => {
    const { container } = renderPanel({ search: RELATIONSHIPS_SEARCH });

    await requestDeletionFromCardMenu();
    await answerDeletion(messages.common.confirmation.cancel);

    await waitFor(() => expect(container).toContainElement(focusedElement()));
    expect(screen.getByRole("button", { name: openLabel(RELATIONSHIP) })).toBeInTheDocument();
  });
});

describe("BookCharactersPanel with an unknown character count", () => {
  beforeEach(() => {
    seed({ relationships: [] });
  });

  it("offers nothing it may have to take back until the characters are counted", async () => {
    const events: UrlUpdateEvent[] = [];
    const releaseSummary = holdSummary();
    const { queryClient } = renderPanel({
      onUrlUpdate: (event) => events.push(event),
      search: RELATIONSHIPS_SEARCH,
    });
    await waitFor(() => expect(getRequests(API.relationships)).not.toHaveLength(0));
    await settleRequests(queryClient, 1);

    expect(queryModes()).not.toBeInTheDocument();
    expect(queryMapLink()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.list.empty.create })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: characters.needsSecond.title }),
    ).not.toBeInTheDocument();
    expect(events).toEqual([]);

    releaseSummary();

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).toBeInTheDocument();
  });

  it("reports a failed count and recovers through the retry", async () => {
    respondToSummary = failSummary;
    renderPanel({ search: RELATIONSHIPS_SEARCH });

    const alert = await screen.findByRole("alert");
    expect(screen.queryByText(characters.states.countError)).not.toBeInTheDocument();
    expect(queryRetryButtons()).toHaveLength(1);
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: characters.needsSecond.title }),
    ).not.toBeInTheDocument();

    respondToSummary = bookSummary;
    await userEvent.click(within(alert).getByRole("button", { name: copy.list.error.retry }));

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).toBeInTheDocument();
  });
});

describe("BookCharactersPanel with a failed character count", () => {
  const countError = characters.states.countError;

  beforeEach(() => {
    respondToSummary = failSummary;
  });

  it("reports the failed count next to the loaded roster and offers no map", async () => {
    const { queryClient } = renderPanel();

    expect(await screen.findByText(countError)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    await settleRequests(queryClient);

    expect(queryRetryButtons()).toHaveLength(1);
    expect(queryMapLink()).not.toBeInTheDocument();
  });

  it("replaces the report with the map link once the retry succeeds", async () => {
    const { queryClient } = renderPanel();
    const retry = await findSettledRetry({ queryClient });
    respondToSummary = bookSummary;

    await userEvent.click(retry);

    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
    expect(screen.queryByText(countError)).not.toBeInTheDocument();
  });

  it("keeps focus on the status region after the report goes away", async () => {
    const { queryClient } = renderPanel();
    const retry = await findSettledRetry({ queryClient });
    respondToSummary = bookSummary;

    await userEvent.click(retry);
    await waitFor(() => expect(screen.queryByText(countError)).not.toBeInTheDocument());
    await settleRequests(queryClient);

    expect(document.body).not.toHaveFocus();
    expect(document.activeElement).toHaveRole("status");
  });

  it("keeps the recorded relationships listed without offering a new one or the map", async () => {
    const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });

    expect(await screen.findByText(countError)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: openLabel(RELATIONSHIP) }),
    ).toBeInTheDocument();
    await settleRequests(queryClient);

    expect(queryRetryButtons()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: copy.toolbar.create })).not.toBeInTheDocument();
    expect(queryMapLink()).not.toBeInTheDocument();
  });

  it("offers a new relationship and the map once the retry succeeds", async () => {
    const { queryClient } = renderPanel({ search: RELATIONSHIPS_SEARCH });
    const retry = await findSettledRetry({ queryClient });
    respondToSummary = bookSummary;

    await userEvent.click(retry);

    expect(await screen.findByRole("button", { name: copy.toolbar.create })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: openLabel(RELATIONSHIP) })).toBeInTheDocument();
    expect(screen.queryByText(countError)).not.toBeInTheDocument();
  });

  it("offers the retry again over the same roster when it fails once more", async () => {
    const { queryClient } = renderPanel();
    const retry = await findSettledRetry({ queryClient });
    const failedAttempts = getRequests(API.summary).length;

    await userEvent.click(retry);
    await waitFor(() => expect(getRequests(API.summary).length).toBeGreaterThan(failedAttempts));
    await settleRequests(queryClient);

    expect(await screen.findByText(countError)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.retry })).toBeEnabled(),
    );
    expect(screen.getByRole("heading", { name: GERALT.name })).toBeInTheDocument();
  });

  it.each([
    { label: messages.common.retry, origin: "the report", search: "?tab=characters" },
    {
      label: copy.list.error.retry,
      origin: "the empty relationship list",
      search: RELATIONSHIPS_SEARCH,
    },
  ])("keeps the mode switcher while a retry from $origin runs", async ({ label, search }) => {
    seed({ relationships: [] });
    const { queryClient } = renderPanel({ search });
    const retry = await findSettledRetry({ label, queryClient });
    const releaseSummary = holdSummary();

    await userEvent.click(retry);
    await settleRequests(queryClient, 1);

    expect(screen.getByRole("radiogroup", { name: viewModes.label })).toBeInTheDocument();

    releaseSummary();

    expect(await screen.findByRole("link", { name: viewModes.openGraph })).toBeInTheDocument();
  });

  it("leaves the only retry to the roster when the roster fails too", async () => {
    fetchMock.mockImplementation((input, init) =>
      new URL(String(input), "http://localhost").pathname === API.roster
        ? json({ message: "boom" }, 500)
        : respond(input, init),
    );
    const { queryClient } = renderPanel();

    await findSettledRetry({ label: characters.states.retry, queryClient });

    expect(queryRetryButtons()).toHaveLength(1);
    expect(screen.queryByText(countError)).not.toBeInTheDocument();
  });
});
