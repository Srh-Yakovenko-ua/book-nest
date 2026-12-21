import "@testing-library/jest-dom/vitest";

import type {
  CharacterRelationshipGroupView,
  CharacterRelationshipListItemView,
  Nullable,
  RelationshipCategoryCounts,
  SafeBookStateView,
  SafeRelationshipEdgeView,
} from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import type {
  RelationshipAction,
  RelationshipBookOption,
  RelationshipEditAction,
  RelationshipRemoveBookDetailsAction,
} from "../model/relationship-adapter";
import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipBookState,
  makeRelationshipEdge,
  makeRelationshipGroupsPage,
  makeRelationshipListItem,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { CharacterRelationshipGroups } from "./character-relationship-groups";
import { RelationshipList } from "./relationship-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

type GroupsRender = {
  bookOptions?: readonly RelationshipBookOption[];
  onCreate?: () => void;
  onDelete?: RelationshipAction;
  onEdit?: RelationshipEditAction;
  onRemoveBookDetails?: RelationshipRemoveBookDetailsAction;
  onUrlUpdate?: OnUrlUpdateFunction;
  scope?: RelationshipScope;
  search?: string;
  unfilteredTotal?: Nullable<number>;
};

type GroupsReply = (url: URL) => Promise<Response>;

type SymmetricItem = {
  edge: Partial<SafeRelationshipEdgeView>;
  state?: Partial<SafeBookStateView>;
};

const copy = messages.relationships;
const hubCopy = messages.characters.page.hub;
const activeFilters = messages.common.filters;
const collectionCopy = messages.common.collection;
const openGraphLabel = messages.characters.viewModes.openGraph;

const translate = createTranslator({ locale: "uk", messages, namespace: "relationships" });

const BOOKS = {
  context: RELATIONSHIP_FIXTURE.book,
  other: RELATIONSHIP_FIXTURE.secondBook,
} as const;

const CONTEXT_CONTROL = "Вибір книги";

const PATHS = {
  flat: "/api/character-relationships",
  groups: "/api/character-relationships/groups",
} as const;

const PEOPLE = {
  ciri: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.ciri),
  focus: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.geralt),
  yennefer: makeRelationshipParticipant(RELATIONSHIP_FIXTURE.yennefer),
} as const;

const SCOPES = {
  global: { characterId: PEOPLE.focus.id, contextBookId: null, kind: "character" },
  inBook: { characterId: PEOPLE.focus.id, contextBookId: BOOKS.context.id, kind: "character" },
} as const satisfies Record<string, RelationshipScope>;

const CIRI_MENU_LABEL = new RegExp(
  `^${copy.groups.rowMenu.replace("{name}", PEOPLE.ciri.name).replace("{role}", "")}`,
  "u",
);

const ITEMS = {
  ciriEnemy: symmetricItem({
    edge: { id: "rel-ciri-enemy", target: PEOPLE.ciri, type: "enemy_of" },
  }),
  ciriRival: symmetricItem({
    edge: { id: "rel-ciri-rival", target: PEOPLE.ciri, type: "rival_of" },
  }),
  yenneferFriend: symmetricItem({
    edge: {
      category: "social",
      id: "rel-yennefer-friend",
      target: PEOPLE.yennefer,
      type: "friend_of",
    },
  }),
} as const;

const GROUPS: Record<"ciri" | "yennefer", CharacterRelationshipGroupView> = {
  ciri: { counterpart: PEOPLE.ciri, relationships: [ITEMS.ciriEnemy, ITEMS.ciriRival] },
  yennefer: { counterpart: PEOPLE.yennefer, relationships: [ITEMS.yenneferFriend] },
};

const CATEGORY_COUNTS: RelationshipCategoryCounts = {
  all: 17,
  byCategory: {
    conflict: 2,
    custom: 0,
    family: 14,
    hierarchy: 0,
    mentorship: 0,
    romantic: 1,
    social: 0,
    supernatural: 0,
  },
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const openDetails = vi.fn<RelationshipAction>();

mockIntersectionObserver();

let respondToGroups: GroupsReply;

function categoryChip(label: string, count: number): HTMLElement {
  return categoryChips().getByRole("button", { name: `${label} ${count}` });
}

function categoryChips() {
  return within(screen.getByRole("toolbar", { name: copy.toolbar.categoriesLabel }));
}

function ciriGroupReply(item: CharacterRelationshipListItemView): GroupsReply {
  return () =>
    json(makeRelationshipGroupsPage([{ counterpart: PEOPLE.ciri, relationships: [item] }]));
}

async function findCard(counterpartName: string): Promise<HTMLElement> {
  const cards = await screen.findAllByRole("article");
  const card = cards.find(
    (article) => within(article).queryByRole("heading", { name: counterpartName }) !== null,
  );
  if (card === undefined) throw new Error(`no card for ${counterpartName}`);
  return card;
}

async function findRow(counterpartName: string, position: number): Promise<HTMLElement> {
  const row = within(await findCard(counterpartName))
    .getAllByRole("listitem")
    .at(position);
  if (row === undefined) throw new Error(`no row ${position} for ${counterpartName}`);
  return row;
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

function noResultsAction(name: string): HTMLElement {
  const action = screen.getAllByRole("button", { name }).at(-1);
  if (action === undefined) throw new Error(`no no-results action named ${name}`);
  return action;
}

function removeChipLabel(label: string): string {
  return activeFilters.removeFilter.replace("{label}", label);
}

function renderGroups({
  bookOptions,
  onCreate,
  onDelete,
  onEdit,
  onRemoveBookDetails,
  onUrlUpdate,
  scope = SCOPES.global,
  search = "",
  unfilteredTotal,
}: GroupsRender = {}) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <RelationshipList
        bookOptions={bookOptions}
        contextControl={<p>{CONTEXT_CONTROL}</p>}
        onCreate={onCreate}
        onDelete={onDelete}
        onEdit={onEdit}
        onOpen={openDetails}
        onRemoveBookDetails={onRemoveBookDetails}
        scope={scope}
        unfilteredTotal={unfilteredTotal}
      />
    </NuqsTestingAdapter>,
  );
}

function rowButton(row: HTMLElement, counterpartName: string): HTMLElement {
  return within(row).getByRole("button", { name: new RegExp(`^${counterpartName},`, "u") });
}

function symmetricItem({ edge, state = {} }: SymmetricItem): CharacterRelationshipListItemView {
  return makeRelationshipListItem({
    effectiveState: makeRelationshipBookState({ description: null, ...state }),
    relationship: makeRelationshipEdge({
      category: "conflict",
      directionality: "symmetric",
      ...edge,
    }),
  });
}

beforeEach(() => {
  respondToGroups = () => json(makeRelationshipGroupsPage([GROUPS.ciri, GROUPS.yennefer]));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname === PATHS.groups) return respondToGroups(url);
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterRelationshipGroups cards", () => {
  it("renders one card per counterpart from the groups endpoint", async () => {
    renderGroups();

    expect(await screen.findAllByRole("article")).toHaveLength(2);
    expect(
      fetchMock.mock.calls.some(
        ([input]) => new URL(String(input), "http://localhost").pathname === PATHS.flat,
      ),
    ).toBe(false);
  });

  it("shows the counterpart as the only link of its card with the number of relationships", async () => {
    renderGroups();

    const card = within(await findCard(PEOPLE.ciri.name));

    expect(card.getAllByRole("link")).toHaveLength(1);
    expect(card.getByRole("link", { name: PEOPLE.ciri.name })).toBeInTheDocument();
    expect(card.getByText("2 зв’язки")).toBeInTheDocument();
  });

  it("lists a row per relationship named by the counterpart's role", async () => {
    renderGroups();

    const card = within(await findCard(PEOPLE.ciri.name));

    expect(card.getAllByRole("listitem")).toHaveLength(2);
    expect(card.getByText(copy.types.enemy_of)).toBeInTheDocument();
    expect(card.getByText(copy.types.rival_of)).toBeInTheDocument();
  });

  it("names neither the focus character nor the direction or type badge on a card", async () => {
    renderGroups();

    const card = within(await findCard(PEOPLE.ciri.name));

    expect(card.queryByText(new RegExp(PEOPLE.focus.name, "u"))).not.toBeInTheDocument();
    expect(card.queryByText(/[←→↔]/u)).not.toBeInTheDocument();
    expect(card.queryByText(copy.directionality.symmetric)).not.toBeInTheDocument();
    expect(card.getAllByText(copy.types.enemy_of)).toHaveLength(1);
    expect(card.getAllByText(copy.types.rival_of)).toHaveLength(1);
  });

  it("counts the characters and relationships of the whole result, not of the loaded groups", async () => {
    respondToGroups = () =>
      json(
        makeRelationshipGroupsPage([GROUPS.ciri, GROUPS.yennefer], {
          pagesCount: 3,
          relationshipCount: 12,
          totalCount: 5,
        }),
      );

    renderGroups();

    expect(
      await screen.findByText(translate("results.characters.partial", { loaded: 2, total: 5 })),
    ).toBeInTheDocument();
    expect(screen.getByText(translate("list.count", { count: 12 }))).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: copy.groups.heading }),
    ).toBeInTheDocument();
  });

  it.each([
    { characters: 1, groups: [GROUPS.yennefer] },
    { characters: 2, groups: [GROUPS.ciri, GROUPS.yennefer] },
  ])("uses the plural form for $characters loaded characters", async ({ characters, groups }) => {
    respondToGroups = () => json(makeRelationshipGroupsPage(groups));

    renderGroups();

    expect(
      await screen.findByText(translate("results.characters.total", { count: characters })),
    ).toBeInTheDocument();
  });

  it("names the found characters and their relationships for a search", async () => {
    respondToGroups = () => json(makeRelationshipGroupsPage([GROUPS.ciri, GROUPS.yennefer]));

    renderGroups({ search: "?relQ=Цірі" });

    expect(
      await screen.findByText(translate("results.characters.found", { count: 2 })),
    ).toBeInTheDocument();
    expect(screen.getByText(translate("list.count", { count: 3 }))).toBeInTheDocument();
  });
});

describe("CharacterRelationshipGroups row actions", () => {
  it("opens the relationship of the clicked row", async () => {
    renderGroups();

    await userEvent.click(rowButton(await findRow(PEOPLE.ciri.name, 1), PEOPLE.ciri.name));

    expect(openDetails).toHaveBeenCalledExactlyOnceWith(ITEMS.ciriRival.relationship.id);
  });

  it("hands the row's relationship and its menu trigger to edit from its menu", async () => {
    const onEdit = vi.fn<RelationshipEditAction>();
    renderGroups({ onDelete: vi.fn<RelationshipAction>(), onEdit });

    const row = await findRow(PEOPLE.ciri.name, 1);
    const menuTrigger = within(row).getByRole("button", { name: CIRI_MENU_LABEL });
    await userEvent.click(menuTrigger);
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.actions.edit }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(ITEMS.ciriRival.relationship.id, {
      hasHiddenValues: false,
      returnFocusTo: menuTrigger,
    });
    expect(openDetails).not.toHaveBeenCalled();
  });

  it("hands the row's relationship to delete from its menu", async () => {
    const onDelete = vi.fn<RelationshipAction>();
    renderGroups({ onDelete, onEdit: vi.fn<RelationshipEditAction>() });

    const row = await findRow(PEOPLE.ciri.name, 1);
    await userEvent.click(within(row).getByRole("button", { name: CIRI_MENU_LABEL }));
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.actions.delete }));

    expect(onDelete).toHaveBeenCalledExactlyOnceWith(ITEMS.ciriRival.relationship.id);
    expect(openDetails).not.toHaveBeenCalled();
  });

  it("offers the book details removal between the edit and the global delete in a book context", async () => {
    renderGroups({
      onDelete: vi.fn<RelationshipAction>(),
      onEdit: vi.fn<RelationshipAction>(),
      onRemoveBookDetails: vi.fn<RelationshipRemoveBookDetailsAction>(),
      scope: SCOPES.inBook,
    });

    const row = await findRow(PEOPLE.ciri.name, 1);
    await userEvent.click(within(row).getByRole("button", { name: CIRI_MENU_LABEL }));
    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "Редагувати зв’язок",
      "Прибрати подробиці з цієї книги",
      "Видалити зв’язок усюди",
    ]);
  });

  it("hands the row relationship and the context book to the book details removal", async () => {
    const onRemoveBookDetails = vi.fn<RelationshipRemoveBookDetailsAction>();
    renderGroups({
      onEdit: vi.fn<RelationshipAction>(),
      onRemoveBookDetails,
      scope: SCOPES.inBook,
    });

    const row = await findRow(PEOPLE.ciri.name, 1);
    await userEvent.click(within(row).getByRole("button", { name: CIRI_MENU_LABEL }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: copy.card.actions.removeBookDetails }),
    );

    expect(onRemoveBookDetails).toHaveBeenCalledExactlyOnceWith({
      bookId: BOOKS.context.id,
      bookTitle: BOOKS.context.title,
      relationshipId: ITEMS.ciriRival.relationship.id,
    });
    expect(openDetails).not.toHaveBeenCalled();
  });

  it("offers no book details removal outside a book context", async () => {
    renderGroups({
      onDelete: vi.fn<RelationshipAction>(),
      onEdit: vi.fn<RelationshipAction>(),
      onRemoveBookDetails: vi.fn<RelationshipRemoveBookDetailsAction>(),
    });

    const row = await findRow(PEOPLE.ciri.name, 1);
    await userEvent.click(within(row).getByRole("button", { name: CIRI_MENU_LABEL }));
    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "Редагувати зв’язок",
      "Видалити зв’язок усюди",
    ]);
  });

  it("offers no row menu when the page can neither edit nor delete", async () => {
    renderGroups();

    const row = within(await findRow(PEOPLE.ciri.name, 1));

    expect(row.getAllByRole("button")).toHaveLength(1);
    expect(row.queryByRole("button", { name: CIRI_MENU_LABEL })).not.toBeInTheDocument();
  });

  it("keeps the row menu beside the row button, not inside it", async () => {
    renderGroups({ onEdit: vi.fn<RelationshipAction>() });

    const row = await findRow(PEOPLE.ciri.name, 1);

    expect(within(row).getByRole("button", { name: CIRI_MENU_LABEL })).toBeInTheDocument();
    expect(
      within(rowButton(row, PEOPLE.ciri.name)).queryByRole("button", { name: CIRI_MENU_LABEL }),
    ).not.toBeInTheDocument();
  });
});

describe("CharacterRelationshipGroups profile link", () => {
  it.each([
    {
      expectedHref: `/characters/${PEOPLE.ciri.id}`,
      name: "links the counterpart's global profile in the global view",
      scope: SCOPES.global,
    },
    {
      expectedHref: `/characters/${PEOPLE.ciri.id}?tab=books&bookId=${BOOKS.context.id}`,
      name: "links the counterpart's profile in the context book",
      scope: SCOPES.inBook,
    },
  ])("$name", async ({ expectedHref, scope }) => {
    renderGroups({ scope });

    const card = within(await findCard(PEOPLE.ciri.name));

    expect(card.getByRole("link", { name: PEOPLE.ciri.name })).toHaveAttribute(
      "href",
      expectedHref,
    );
  });
});

describe("CharacterRelationshipGroups header", () => {
  it.each([
    { books: [BOOKS.context], name: "one book" },
    { books: [BOOKS.context, BOOKS.other], name: "two books" },
  ])("offers no map for a character in $name", async ({ books }) => {
    renderGroups({ bookOptions: books });
    await findCard(PEOPLE.ciri.name);

    expect(screen.queryByRole("link", { name: openGraphLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: openGraphLabel })).not.toBeInTheDocument();
  });

  it.each<{ name: string; reply: GroupsReply; settled: () => Promise<HTMLElement> }>([
    {
      name: "while the groups load",
      reply: () => new Promise<Response>(() => {}),
      settled: () => screen.findByText(collectionCopy.results.loading),
    },
    {
      name: "when the groups fail to load",
      reply: () => json({ message: "boom" }, 500),
      settled: () => screen.findByText(copy.list.error.title),
    },
    {
      name: "when the character has no relationships",
      reply: () => json(makeRelationshipGroupsPage([])),
      settled: () => screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    },
  ])("keeps the book choice $name", async ({ reply, settled }) => {
    respondToGroups = reply;

    renderGroups();

    expect(await settled()).toBeInTheDocument();
    expect(screen.getByText(CONTEXT_CONTROL)).toBeInTheDocument();
  });
});

describe("CharacterRelationshipGroups empty scope", () => {
  it("offers one create button in the heading and no toolbar when no criteria are set", async () => {
    const onCreate = vi.fn<() => void>();
    respondToGroups = () => json(makeRelationshipGroupsPage([]));

    renderGroups({ onCreate });

    await screen.findByRole("heading", { name: copy.list.empty.readingScope.title });
    await userEvent.click(screen.getByRole("button", { name: copy.list.empty.create }));

    expect(onCreate).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: copy.toolbar.categoriesLabel }),
    ).not.toBeInTheDocument();
  });

  it("keeps the toolbar of criteria left in the URL when the character is known to show none", async () => {
    const onCreate = vi.fn<() => void>();
    respondToGroups = () => json(makeRelationshipGroupsPage([]));

    renderGroups({ onCreate, search: "?relQ=Цірі&relCat=conflict", unfilteredTotal: 0 });

    await screen.findByRole("heading", { name: copy.list.empty.readingScope.title });

    expect(screen.getAllByRole("button", { name: copy.list.empty.create })).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toBeInTheDocument();
  });

  it("names no hidden relationships when the chosen book shows none within the reading progress", async () => {
    respondToGroups = () => json(makeRelationshipGroupsPage([]));

    renderGroups({ scope: SCOPES.inBook });

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).toBeInTheDocument();
  });

  it("shows placeholders without the toolbar while a book known to show none loads", async () => {
    respondToGroups = () => new Promise<Response>(() => undefined);

    renderGroups({ onCreate: vi.fn<() => void>(), scope: SCOPES.inBook, unfilteredTotal: 0 });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      screen.queryByRole("heading", { name: copy.list.empty.readingScope.title }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: copy.list.empty.create })).toHaveLength(1);
    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("toolbar", { name: copy.toolbar.categoriesLabel }),
    ).not.toBeInTheDocument();
  });

  it("keeps the search while a search in a book known to be empty loads", async () => {
    respondToGroups = () => new Promise<Response>(() => undefined);

    renderGroups({ scope: SCOPES.inBook, search: "?relQ=Цірі", unfilteredTotal: 0 });

    await screen.findByText(collectionCopy.results.loading);
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toBeInTheDocument();
  });

  it("keeps creating and the toolbar while a book known to have relationships loads", async () => {
    respondToGroups = () => new Promise<Response>(() => undefined);

    renderGroups({ onCreate: vi.fn<() => void>(), scope: SCOPES.inBook, unfilteredTotal: 4 });

    await screen.findByText(collectionCopy.results.loading);
    expect(screen.getByRole("button", { name: copy.list.empty.create })).toBeInTheDocument();
    expect(screen.getByRole("toolbar", { name: copy.toolbar.categoriesLabel })).toBeInTheDocument();
  });
});

describe("CharacterRelationshipGroups in a book without visible relationships", () => {
  function renderInBook({
    characterTotal,
    onShowAllBooks,
  }: {
    characterTotal: Nullable<number>;
    onShowAllBooks: () => void;
  }) {
    respondToGroups = () => json(makeRelationshipGroupsPage([]));
    renderWithProviders(
      <NuqsTestingAdapter hasMemory>
        <CharacterRelationshipGroups
          bookOptions={[BOOKS.context, BOOKS.other]}
          characterTotal={characterTotal}
          contextControl={<p>{CONTEXT_CONTROL}</p>}
          onCreate={vi.fn<() => void>()}
          onOpen={openDetails}
          onShowAllBooks={onShowAllBooks}
          scope={SCOPES.inBook}
          unfilteredTotal={0}
        />
      </NuqsTestingAdapter>,
    );
  }

  it.each([
    {
      characterTotal: 3,
      name: "offers every book when the character shows relationships elsewhere",
      offered: 1,
    },
    {
      characterTotal: null,
      name: "offers no way to every book while the other relationships are unknown",
      offered: 0,
    },
  ])("$name", async ({ characterTotal, offered }) => {
    renderInBook({ characterTotal, onShowAllBooks: vi.fn<() => void>() });

    await screen.findByRole("heading", { name: copy.list.empty.readingScope.title });

    expect(
      screen.queryAllByRole("button", { name: hubCopy.contextRecovery.showAllBooks }),
    ).toHaveLength(offered);
    expect(screen.getAllByRole("button", { name: copy.list.empty.create })).toHaveLength(1);
  });

  it("changes only the book scope of the tab and moves focus to the heading", async () => {
    const onShowAllBooks = vi.fn<() => void>();
    renderInBook({ characterTotal: 3, onShowAllBooks });

    await userEvent.click(
      await screen.findByRole("button", { name: hubCopy.contextRecovery.showAllBooks }),
    );

    expect(onShowAllBooks).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: copy.groups.heading })).toHaveFocus();
  });
});

describe("CharacterRelationshipGroups announcements without results", () => {
  it.each<{
    announcement: string;
    name: string;
    scope?: RelationshipScope;
    search?: string;
    title: string;
  }>([
    {
      announcement: copy.list.empty.readingScope.title,
      name: "the shown title of a book without visible relationships",
      scope: SCOPES.inBook,
      title: copy.list.empty.readingScope.title,
    },
    {
      announcement: copy.list.empty.readingScope.title,
      name: "the shown title of a character without visible relationships",
      title: copy.list.empty.readingScope.title,
    },
    {
      announcement: collectionCopy.results.empty,
      name: "the empty results of filters that match nothing",
      search: "?relCat=conflict",
      title: copy.groups.noResults.filters.title,
    },
    {
      announcement: collectionCopy.results.empty,
      name: "the empty results of a search that matches nothing",
      search: "?relQ=дракон",
      title: copy.groups.noResults.search.title,
    },
  ])("announces $name", async ({ announcement, scope, search, title }) => {
    respondToGroups = () => json(makeRelationshipGroupsPage([]));

    renderGroups({ scope, search });

    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    const announced = screen.getAllByRole("status").map((region) => region.textContent ?? "");
    expect(announced.join(" ")).toContain(announcement);
  });
});

describe("CharacterRelationshipGroups no results", () => {
  it("keeps the toolbar and the chosen category when nothing matches", async () => {
    respondToGroups = () => json(makeRelationshipGroupsPage([]));

    renderGroups({ search: "?relCat=conflict&relSort=name_desc" });

    expect(
      await screen.findByRole("heading", { name: copy.groups.noResults.filters.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toBeInTheDocument();
    expect(categoryChip(copy.categories.conflict, 0)).toHaveAttribute("aria-pressed", "true");
  });

  it("removes a chosen category that matches nothing through its own chip", async () => {
    const events: UrlUpdateEvent[] = [];
    respondToGroups = () => json(makeRelationshipGroupsPage([]));
    renderGroups({
      onUrlUpdate: (event) => events.push(event),
      search: "?relCat=conflict&relSort=name_desc",
    });
    await screen.findByRole("heading", { name: copy.groups.noResults.filters.title });

    await userEvent.click(categoryChip(copy.categories.conflict, 0));

    await waitFor(() =>
      expect(Object.fromEntries(lastUrl(events))).toEqual({ relSort: "name_desc" }),
    );
  });

  it.each([
    {
      action: collectionCopy.search.clear,
      criteria: "relQ=дракон",
      name: "only the search",
      title: copy.groups.noResults.search.title,
    },
    {
      action: activeFilters.clearAll,
      criteria: "relCat=conflict&relCanon=true",
      name: "every filter",
      title: copy.groups.noResults.filters.title,
    },
    {
      action: activeFilters.clearAll,
      criteria: `relBook=${BOOKS.other.id}`,
      name: "a book filter left over in the URL",
      title: copy.groups.noResults.filters.title,
    },
    {
      action: activeFilters.clearAll,
      criteria: `relQ=дракон&relStatus=ended&relBook=${BOOKS.other.id}`,
      name: "the search together with every filter",
      title: copy.groups.noResults.searchAndFilters.title,
    },
  ])("clears $name and keeps the chosen book and the sort", async ({ action, criteria, title }) => {
    const events: UrlUpdateEvent[] = [];
    respondToGroups = () => json(makeRelationshipGroupsPage([]));
    renderGroups({
      onUrlUpdate: (event) => events.push(event),
      scope: SCOPES.inBook,
      search: `?relContext=${BOOKS.context.id}&relSort=name_desc&${criteria}`,
    });
    await screen.findByRole("heading", { name: title });

    await userEvent.click(noResultsAction(action));

    await waitFor(() =>
      expect(Object.fromEntries(lastUrl(events))).toEqual({
        relContext: BOOKS.context.id,
        relSort: "name_desc",
      }),
    );
  });
});

describe("CharacterRelationshipGroups active filter chips", () => {
  it("removes one relationship type through its chip", async () => {
    const events: UrlUpdateEvent[] = [];
    renderGroups({
      onUrlUpdate: (event) => events.push(event),
      search: "?relType=enemy_of,rival_of",
    });
    await findCard(PEOPLE.ciri.name);

    await userEvent.click(
      screen.getByRole("button", { name: removeChipLabel(copy.types.enemy_of) }),
    );

    await waitFor(() => expect(lastUrl(events).get("relType")).toBe("rival_of"));
  });

  it("clears every criterion but the sort from the chips", async () => {
    const events: UrlUpdateEvent[] = [];
    renderGroups({
      onUrlUpdate: (event) => events.push(event),
      search: "?relCat=conflict&relType=enemy_of&relCanon=true&relSort=name_desc",
    });
    await findCard(PEOPLE.ciri.name);

    await userEvent.click(screen.getByRole("button", { name: activeFilters.clearAll }));

    await waitFor(() => expect(lastUrl(events).has("relType")).toBe(false));
    expect(Array.from(lastUrl(events).keys())).toEqual(["relSort"]);
    expect(lastUrl(events).get("relSort")).toBe("name_desc");
  });

  it("shows no chips for a sort alone", async () => {
    renderGroups({ search: "?relSort=name_desc" });
    await findCard(PEOPLE.ciri.name);

    expect(
      screen.queryByRole("group", { name: activeFilters.activeLabel }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: activeFilters.clearAll })).not.toBeInTheDocument();
  });

  it("shows a sheet filter as a chip but neither the search nor a chosen category", async () => {
    renderGroups({ search: "?relQ=Цірі&relCat=conflict&relCanon=true" });
    await findCard(PEOPLE.ciri.name);

    const chips = within(screen.getByRole("group", { name: activeFilters.activeLabel }));
    expect(chips.getAllByRole("button")).toEqual([
      chips.getByRole("button", { name: removeChipLabel(copy.filters.canonical.canonical) }),
      chips.getByRole("button", { name: activeFilters.clearAll }),
    ]);
  });
});

describe("CharacterRelationshipGroups all categories chip", () => {
  it("presses the all chip when no category is chosen", async () => {
    renderGroups();
    await findCard(PEOPLE.ciri.name);

    expect(categoryChip(copy.groups.allCategories, 3)).toHaveAttribute("aria-pressed", "true");
  });

  it("clears only the categories through the all chip", async () => {
    const events: UrlUpdateEvent[] = [];
    renderGroups({
      onUrlUpdate: (event) => events.push(event),
      search: "?relCat=family,conflict&relType=enemy_of&relSort=name_desc",
    });
    await findCard(PEOPLE.ciri.name);
    expect(categoryChip(copy.groups.allCategories, 3)).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(categoryChip(copy.groups.allCategories, 3));

    await waitFor(() => expect(lastUrl(events).has("relCat")).toBe(false));
    expect(lastUrl(events).get("relType")).toBe("enemy_of");
    expect(lastUrl(events).get("relSort")).toBe("name_desc");
  });

  it("keeps several chosen categories together under the one relCat key", async () => {
    const events: UrlUpdateEvent[] = [];
    renderGroups({ onUrlUpdate: (event) => events.push(event) });
    await findCard(PEOPLE.ciri.name);

    await userEvent.click(categoryChip(copy.categories.social, 1));
    await userEvent.click(categoryChip(copy.categories.conflict, 2));

    await waitFor(() => expect(lastUrl(events).get("relCat")).toBe("social,conflict"));
    expect(categoryChip(copy.categories.social, 1)).toHaveAttribute("aria-pressed", "true");
    expect(categoryChip(copy.categories.conflict, 2)).toHaveAttribute("aria-pressed", "true");
    expect(categoryChip(copy.groups.allCategories, 3)).toHaveAttribute("aria-pressed", "false");
  });
});

describe("CharacterRelationshipGroups category counts", () => {
  it("counts each chip and leaves out the categories with no relationships", async () => {
    respondToGroups = () =>
      json(makeRelationshipGroupsPage([GROUPS.ciri], { categoryCounts: CATEGORY_COUNTS }));

    renderGroups();
    await findCard(PEOPLE.ciri.name);

    expect(categoryChips().getAllByRole("button")).toEqual([
      categoryChip(copy.groups.allCategories, 17),
      categoryChip(copy.categories.family, 14),
      categoryChip(copy.categories.romantic, 1),
      categoryChip(copy.categories.conflict, 2),
    ]);
  });

  it("keeps the chip counts while the chosen category loads", async () => {
    respondToGroups = (url) =>
      url.searchParams.has("categories")
        ? new Promise<Response>(() => {})
        : json(makeRelationshipGroupsPage([GROUPS.ciri], { categoryCounts: CATEGORY_COUNTS }));

    renderGroups();
    await findCard(PEOPLE.ciri.name);
    await userEvent.click(categoryChip(copy.categories.conflict, 2));

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([input]) => String(input))).toContainEqual(
        expect.stringContaining("categories=conflict"),
      ),
    );
    expect(categoryChips().getAllByRole("button")).toEqual([
      categoryChip(copy.groups.allCategories, 17),
      categoryChip(copy.categories.family, 14),
      categoryChip(copy.categories.romantic, 1),
      categoryChip(copy.categories.conflict, 2),
    ]);
  });

  it("offers every category without numbers before the first counts arrive", async () => {
    respondToGroups = () => new Promise<Response>(() => {});

    renderGroups();

    const chips = within(
      await screen.findByRole("toolbar", { name: copy.toolbar.categoriesLabel }),
    );
    expect(chips.getAllByRole("button")).toEqual([
      chips.getByRole("button", { name: copy.groups.allCategories }),
      chips.getByRole("button", { name: copy.categories.family }),
      chips.getByRole("button", { name: copy.categories.romantic }),
      chips.getByRole("button", { name: copy.categories.social }),
      chips.getByRole("button", { name: copy.categories.conflict }),
      chips.getByRole("button", { name: copy.categories.mentorship }),
      chips.getByRole("button", { name: copy.categories.hierarchy }),
      chips.getByRole("button", { name: copy.categories.supernatural }),
      chips.getByRole("button", { name: copy.categories.custom }),
    ]);
  });
});

describe("CharacterRelationshipGroups row details", () => {
  it("hides an active state by default", async () => {
    respondToGroups = ciriGroupReply(
      symmetricItem({
        edge: { id: "rel-ciri-enemy", target: PEOPLE.ciri, type: "enemy_of" },
        state: { status: "active" },
      }),
    );

    renderGroups();

    const row = await findRow(PEOPLE.ciri.name, 0);
    expect(rowButton(row, PEOPLE.ciri.name)).not.toHaveTextContent(copy.statuses.active);
  });

  it.each([
    {
      name: "shows an active state once the reader filters by it",
      search: "?relStatus=active",
      status: "active",
    },
    { name: "shows an ended state", search: "", status: "ended" },
  ] as const)("$name", async ({ search, status }) => {
    respondToGroups = ciriGroupReply(
      symmetricItem({
        edge: { id: "rel-ciri-enemy", target: PEOPLE.ciri, type: "enemy_of" },
        state: { status },
      }),
    );

    renderGroups({ search });

    const row = await findRow(PEOPLE.ciri.name, 0);
    expect(rowButton(row, PEOPLE.ciri.name)).toHaveTextContent(copy.statuses[status]);
  });

  it("marks a canonical relationship", async () => {
    respondToGroups = ciriGroupReply(
      symmetricItem({
        edge: { id: "rel-ciri-enemy", isCanonical: true, target: PEOPLE.ciri, type: "enemy_of" },
      }),
    );

    renderGroups();

    const row = await findRow(PEOPLE.ciri.name, 0);
    expect(rowButton(row, PEOPLE.ciri.name)).toHaveTextContent(copy.card.canonical);
  });

  it("leaves a non-canonical relationship unmarked", async () => {
    respondToGroups = ciriGroupReply(
      symmetricItem({
        edge: { id: "rel-ciri-enemy", isCanonical: false, target: PEOPLE.ciri, type: "enemy_of" },
      }),
    );

    renderGroups();

    const row = await findRow(PEOPLE.ciri.name, 0);
    expect(rowButton(row, PEOPLE.ciri.name)).not.toHaveTextContent(copy.card.canonical);
  });

  it("shows a hidden type without its category", async () => {
    respondToGroups = ciriGroupReply(
      makeRelationshipListItem({
        effectiveState: makeRelationshipBookState({ description: null }),
        relationship: makeMaskedRelationshipEdge({
          category: "conflict",
          id: "rel-ciri-hidden",
          target: PEOPLE.ciri,
        }),
      }),
    );

    renderGroups();

    const button = rowButton(await findRow(PEOPLE.ciri.name, 0), PEOPLE.ciri.name);
    expect(button).toHaveTextContent(copy.card.typeHidden);
    expect(button).not.toHaveTextContent(copy.categories.conflict);
  });
});
