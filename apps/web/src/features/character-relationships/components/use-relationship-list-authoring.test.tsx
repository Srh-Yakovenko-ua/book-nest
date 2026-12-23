import type { CharacterRelationshipListItemView } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeCharacterPage,
  makeEditableRelationship,
  makeMaskedRelationshipEdge,
  makeRelationshipBookState,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipPage,
  makeRelationshipParticipant,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { CREATE_CONTEXTS, CREATE_TYPES, pickType } from "./relationship-create-form.fixtures";
import { RelationshipList } from "./relationship-list";
import { useRelationshipListAuthoring } from "./use-relationship-list-authoring";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copy = messages.relationships;
const editor = copy.editor;

const {
  book: BOOK,
  ciri: CIRI,
  geralt: GERALT,
  secondBook: SECOND_BOOK,
  yennefer: YENNEFER,
} = RELATIONSHIP_FIXTURE;

const BOOK_SCOPE: Extract<RelationshipScope, { kind: "book" }> = {
  bookId: BOOK.id,
  kind: "book",
};

const ITEMS = {
  created: makeRelationshipListItem(),
  matchingSearch: makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: "rel-yennefer",
      target: makeRelationshipParticipant(YENNEFER),
    }),
  }),
} as const;

const SEARCH = YENNEFER.name;

const OWNED_PAGE = {
  items: [makeEditableRelationship()],
  page: 1,
  pagesCount: 1,
  pageSize: 20,
  totalCount: 1,
} as const;

const OWNED_MENU = copy.card.actions.menu
  .replace("{source}", GERALT.name)
  .replace("{target}", CIRI.name);

const OWNED_PAIR = copy.owner.pair.replace("{source}", GERALT.name).replace("{target}", CIRI.name);

const OWNER_VIEW_CREATE = "Create beside the owner records";

const PATHS = {
  createdDetails: `/api/character-relationships/${ITEMS.created.relationship.id}`,
  customTypes: "/api/character-relationship-custom-types",
  editable: `/api/character-relationships/${ITEMS.created.relationship.id}/edit`,
  owned: "/api/character-relationships/owned",
  relationships: "/api/character-relationships",
  roster: `/api/books/${BOOK.id}/characters`,
  secondRoster: `/api/books/${SECOND_BOOK.id}/characters`,
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let pairMatches: CharacterRelationshipListItemView[] = [];

function answerDuplicateWithoutOwnedMatch() {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "POST" && url.pathname === PATHS.relationships) {
      return jsonResponse(
        { code: "relationship_duplicate", message: "This relationship already exists" },
        409,
      );
    }
    if (method === "GET" && url.pathname === PATHS.owned) {
      return jsonResponse({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 });
    }
    return respond(input, init);
  });
}

async function confirmEditBoundary() {
  const boundary = await screen.findByRole("alertdialog", {
    name: messages.common.spoiler.editBoundary.title,
  });
  await userEvent.click(
    within(boundary).getByRole("button", { name: messages.common.spoiler.editBoundary.confirm }),
  );
}

function createButton(): HTMLElement {
  return screen.getByRole("button", { name: copy.toolbar.create });
}

function detailsParams(): Record<string, string>[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method !== "GET" || url.pathname !== PATHS.createdDetails) return [];
    return [Object.fromEntries(url.searchParams)];
  });
}

function duplicateNotice(): Promise<HTMLElement> {
  return screen.findByRole("group", { name: editor.existing.duplicateTitle });
}

function GlobalCharacterAuthoring() {
  const authoring = useRelationshipListAuthoring(CREATE_CONTEXTS.globalCharacter);

  return (
    <>
      <button onClick={authoring.actions.onCreate} type="button">
        {copy.toolbar.create}
      </button>
      {authoring.dialogs}
    </>
  );
}

function jsonResponse(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

async function openConsent(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: copy.owner.manage }));
  return screen.findByRole("alertdialog", { name: copy.owner.manage });
}

function openLabel(item: CharacterRelationshipListItemView): string {
  return copy.card.open
    .replace("{source}", item.relationship.source.name)
    .replace("{target}", item.relationship.target.name);
}

async function openMatchedDetailsFromCreate(): Promise<HTMLElement> {
  pairMatches = [
    {
      ...ITEMS.created,
      bookSummaries: [
        makeRelationshipBookState({ bookId: SECOND_BOOK.id, bookTitle: SECOND_BOOK.title }),
      ],
      effectiveState: null,
    },
  ];
  await startGlobalCharacterCreate();
  await userEvent.click(
    await within(await duplicateNotice()).findByRole("button", {
      name: editor.existing.actions.openDetails,
    }),
  );
  const details = await screen.findByRole("dialog", { name: copy.details.title });
  await within(details).findByText(copy.details.type.hiddenTitle);
  return details;
}

function ownedRequests(): Record<string, string>[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method !== "GET" || url.pathname !== PATHS.owned) return [];
    return [Object.fromEntries(url.searchParams)];
  });
}

function OwnerViewWithCreate() {
  const authoring = useRelationshipListAuthoring({ bookOptions: [BOOK], scope: BOOK_SCOPE });

  return (
    <>
      <RelationshipList scope={BOOK_SCOPE} {...authoring.actions} />
      <button onClick={authoring.actions.onCreate} type="button">
        {OWNER_VIEW_CREATE}
      </button>
      {authoring.dialogs}
    </>
  );
}

async function pickGuardian(name: string) {
  const roles = await screen.findByRole("radiogroup", {
    name: editor.role.types.guardian_of.question,
  });
  await userEvent.click(within(roles).getByRole("radio", { name }));
}

async function pickParticipant({ name, slot }: { name: string; slot: string }) {
  await userEvent.click(screen.getByRole("combobox", { name: slot }));
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(`${name}$`) }));
}

async function reachOwnedDuplicate(createLabel: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: createLabel }));
  await screen.findByRole("dialog", { name: editor.createTitle });
  await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
  await pickType(CREATE_TYPES.guardianship);
  await pickGuardian(GERALT.name);
  await userEvent.click(screen.getByRole("button", { name: editor.actions.create }));
  return screen.findByRole("button", { name: editor.existing.actions.editOwned });
}

function RelationshipsTab({ scope = BOOK_SCOPE }: { scope?: RelationshipScope }) {
  const authoring = useRelationshipListAuthoring(
    scope.kind === "character"
      ? {
          bookOptions: [BOOK],
          focusCharacter: { avatarUrl: null, id: GERALT.id, name: GERALT.name },
          scope,
        }
      : { bookOptions: [BOOK], scope },
  );

  return (
    <>
      <RelationshipList scope={scope} {...authoring.actions} />
      {authoring.dialogs}
    </>
  );
}

function renderTab({ scope, search }: { scope?: RelationshipScope; search: string }) {
  const events: UrlUpdateEvent[] = [];
  const view = renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={(event) => events.push(event)} searchParams={search}>
      <RelationshipsTab scope={scope} />
      <Toaster />
    </NuqsTestingAdapter>,
  );
  return { ...view, events };
}

function respond(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const route = `${(init?.method ?? "GET").toUpperCase()} ${url.pathname}`;
  switch (route) {
    case `GET ${PATHS.createdDetails}`:
      return jsonResponse(makeRelationshipDetails({ relationship: makeMaskedRelationshipEdge() }));
    case `GET ${PATHS.customTypes}`:
      return jsonResponse(makeCharacterPage([]));
    case `GET ${PATHS.editable}`:
      return jsonResponse(makeEditableRelationship());
    case `GET ${PATHS.owned}`:
      return jsonResponse(OWNED_PAGE);
    case `GET ${PATHS.relationships}`:
      if (url.searchParams.has("otherCharacterId")) {
        return jsonResponse(makeRelationshipPage(pairMatches));
      }
      return jsonResponse(
        makeRelationshipPage([url.searchParams.has("q") ? ITEMS.matchingSearch : ITEMS.created]),
      );
    case `GET ${PATHS.roster}`:
    case `GET ${PATHS.secondRoster}`:
      return jsonResponse(makeCharacterPage([GERALT, CIRI, YENNEFER].map(makeRosterCharacter)));
    case `POST ${PATHS.relationships}`:
      return jsonResponse(makeEditableRelationship(), 201);
    default:
      if (route.startsWith(`GET ${PATHS.relationships}/`)) {
        return jsonResponse({ message: "Not found" }, 404);
      }
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

async function startGlobalCharacterCreate() {
  renderWithProviders(
    <>
      <GlobalCharacterAuthoring />
      <Toaster />
    </>,
  );
  await userEvent.click(screen.getByRole("button", { name: copy.toolbar.create }));
  await screen.findByRole("dialog", { name: editor.createTitle });
  await userEvent.click(screen.getByRole("combobox", { name: editor.book.label }));
  await userEvent.click(await screen.findByRole("option", { name: SECOND_BOOK.title }));
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
  await pickType(CREATE_TYPES.guardianship);
  await pickGuardian(GERALT.name);
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  pairMatches = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(respond);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useRelationshipListAuthoring details", () => {
  it("opens a card's details without touching the search, categories or sort of the list", async () => {
    const { events } = renderTab({ search: "?relCat=family&relSort=newest" });

    await userEvent.click(await screen.findByRole("button", { name: openLabel(ITEMS.created) }));

    const details = await screen.findByRole("dialog", { name: copy.details.title });
    expect(await within(details).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(events).toEqual([]);
  });
});

describe("useRelationshipListAuthoring created toast", () => {
  it("opens the new relationship from the toast while the search hides it, keeping the search", async () => {
    const { events } = renderTab({ search: `?relQ=${SEARCH}` });

    await userEvent.click(await screen.findByRole("button", { name: copy.toolbar.create }));
    await screen.findByRole("dialog", { name: editor.createTitle });
    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await userEvent.click(screen.getByRole("combobox", { name: editor.type.label }));
    await userEvent.click(
      await screen.findByRole("option", { name: new RegExp(`^${copy.types.guardian_of}`) }),
    );
    await pickGuardian(GERALT.name);
    await userEvent.click(screen.getByRole("button", { name: editor.actions.create }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(
      screen.getByRole("button", { name: openLabel(ITEMS.matchingSearch) }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: openLabel(ITEMS.created) }),
    ).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: copy.toast.open }));

    const details = await screen.findByRole("dialog", { name: copy.details.title });
    expect(await within(details).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(within(details).queryByText(copy.details.notAvailable.title)).not.toBeInTheDocument();
    expect(events).toEqual([]);
  });
});

describe("useRelationshipListAuthoring details for the book chosen while creating", () => {
  it("T18 opens a match that has a state for the dialog's book narrowed to that book", async () => {
    pairMatches = [
      {
        ...ITEMS.created,
        bookSummaries: [
          makeRelationshipBookState({ bookId: SECOND_BOOK.id, bookTitle: SECOND_BOOK.title }),
        ],
        effectiveState: null,
      },
    ];
    await startGlobalCharacterCreate();

    await userEvent.click(
      await within(await duplicateNotice()).findByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
    );

    const details = await screen.findByRole("dialog", { name: copy.details.title });
    expect(await within(details).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(detailsParams()).toEqual([
      { contextBookId: SECOND_BOOK.id, scope: "character", scopeId: GERALT.id },
    ]);
  });

  it("T18 opens a match without a state for the dialog's book in the character's global view", async () => {
    pairMatches = [
      {
        ...ITEMS.created,
        bookSummaries: [makeRelationshipBookState({ bookId: BOOK.id, bookTitle: BOOK.title })],
        effectiveState: null,
      },
    ];
    await startGlobalCharacterCreate();

    await userEvent.click(
      await within(await duplicateNotice()).findByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
    );

    const details = await screen.findByRole("dialog", { name: copy.details.title });
    expect(await within(details).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(detailsParams()).toEqual([{ scope: "character", scopeId: GERALT.id }]);
  });

  it("T18 opens the created relationship from the toast narrowed to the dialog's book", async () => {
    await startGlobalCharacterCreate();

    await userEvent.click(screen.getByRole("button", { name: editor.actions.create }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(await screen.findByRole("button", { name: copy.toast.open }));

    const details = await screen.findByRole("dialog", { name: copy.details.title });
    expect(await within(details).findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(detailsParams()).toEqual([
      { contextBookId: SECOND_BOOK.id, scope: "character", scopeId: GERALT.id },
    ]);
  });
});

describe("useRelationshipListAuthoring focus after the details close", () => {
  it("returns focus to the create button when Escape closes a match opened from the create dialog", async () => {
    await openMatchedDetailsFromCreate();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(createButton()).toHaveFocus());
  });

  it("returns focus to the create button when the relationship opened from the created toast closes", async () => {
    await startGlobalCharacterCreate();
    await userEvent.click(screen.getByRole("button", { name: editor.actions.create }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(await screen.findByRole("button", { name: copy.toast.open }));
    const details = await screen.findByRole("dialog", { name: copy.details.title });
    await within(details).findByText(copy.details.type.hiddenTitle);

    await userEvent.click(within(details).getByRole("button", { name: copy.details.close }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(createButton()).toHaveFocus());
  });

  it("returns focus to the card that opened the details", async () => {
    renderTab({ search: "" });
    const card = await screen.findByRole("button", { name: openLabel(ITEMS.created) });
    await userEvent.click(card);
    const details = await screen.findByRole("dialog", { name: copy.details.title });
    await within(details).findByText(copy.details.type.hiddenTitle);

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
  });

  it("returns focus to the card when the edit boundary asked for in its details is cancelled", async () => {
    renderTab({ search: "" });
    const card = await screen.findByRole("button", { name: openLabel(ITEMS.created) });
    await userEvent.click(card);
    const details = await screen.findByRole("dialog", { name: copy.details.title });
    await userEvent.click(
      await within(details).findByRole("button", { name: copy.details.actions.edit }),
    );
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes(PATHS.editable))).toBe(
      false,
    );
  });

  it("returns focus to the card when the editor opened from its details is cancelled clean", async () => {
    renderTab({ search: "" });
    const card = await screen.findByRole("button", { name: openLabel(ITEMS.created) });
    await userEvent.click(card);
    const details = await screen.findByRole("dialog", { name: copy.details.title });
    await userEvent.click(
      await within(details).findByRole("button", { name: copy.details.actions.edit }),
    );
    await confirmEditBoundary();
    const editDialog = await screen.findByRole("dialog", { name: editor.editTitle });

    await userEvent.click(
      await within(editDialog).findByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
  });

  it("returns focus to the card when the deletion asked for in its details is cancelled", async () => {
    renderTab({ search: "" });
    const card = await screen.findByRole("button", { name: openLabel(ITEMS.created) });
    await userEvent.click(card);
    const details = await screen.findByRole("dialog", { name: copy.details.title });
    await userEvent.click(
      await within(details).findByRole("button", { name: copy.details.actions.delete }),
    );
    const confirmation = await screen.findByRole("alertdialog", {
      name: copy.deleteDialog.confirmTitle,
    });

    await userEvent.click(
      within(confirmation).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
  });

  it("returns focus to the create button when the editor opened from a match's details is cancelled clean", async () => {
    const details = await openMatchedDetailsFromCreate();
    await userEvent.click(within(details).getByRole("button", { name: copy.details.actions.edit }));
    await confirmEditBoundary();
    const editDialog = await screen.findByRole("dialog", { name: editor.editTitle });

    await userEvent.click(
      await within(editDialog).findByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(createButton()).toHaveFocus());
  });
});

describe("useRelationshipListAuthoring owner records", () => {
  it("W45 W47 asks before showing the reader's own records and reads none of them yet", async () => {
    renderTab({ search: "" });

    const consent = await openConsent();

    expect(consent).toHaveTextContent(copy.owner.consent);
    expect(within(consent).getByRole("button", { name: copy.owner.confirm })).toBeInTheDocument();
    expect(ownedRequests()).toEqual([]);
  });

  it("keeps the reader list and focuses Manage when the consent is cancelled", async () => {
    renderTab({ search: "" });
    const consent = await openConsent();

    await userEvent.click(
      within(consent).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.owner.manage })).toHaveFocus(),
    );
    expect(screen.getByRole("heading", { name: copy.list.heading })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.owner.heading })).not.toBeInTheDocument();
    expect(ownedRequests()).toEqual([]);
  });

  it("W49 W50 reads the book's own records once and focuses the owner heading after consent", async () => {
    renderTab({ search: "" });
    const consent = await openConsent();

    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));

    const heading = await screen.findByRole("heading", { name: copy.owner.heading });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await screen.findByText(OWNED_PAIR)).toBeInTheDocument();
    expect(ownedRequests()).toHaveLength(1);
    expect(ownedRequests()[0]).toMatchObject({ bookId: BOOK.id });
    expect(ownedRequests()[0]).not.toHaveProperty("characterId");
  });

  it("reads the character's own records by character on a character page", async () => {
    renderTab({
      scope: { characterId: GERALT.id, contextBookId: null, kind: "character" },
      search: "",
    });
    const consent = await openConsent();

    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));

    await screen.findByRole("heading", { name: copy.owner.heading });
    await waitFor(() => expect(ownedRequests()).toHaveLength(1));
    expect(ownedRequests()[0]).toMatchObject({ characterId: GERALT.id });
    expect(ownedRequests()[0]).not.toHaveProperty("bookId");
  });

  it("W48 returns to the reader list and focuses Manage", async () => {
    renderTab({ search: "" });
    const consent = await openConsent();
    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));
    await screen.findByRole("heading", { name: copy.owner.heading });

    await userEvent.click(screen.getByRole("button", { name: copy.owner.return }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.owner.manage })).toHaveFocus(),
    );
    expect(screen.getByRole("heading", { name: copy.list.heading })).toBeInTheDocument();
    expect(screen.queryByText(OWNED_PAIR)).not.toBeInTheDocument();
  });

  it("M14 looks for an owned match first and asks exactly once, from the list, when there is none", async () => {
    answerDuplicateWithoutOwnedMatch();
    renderTab({ search: "" });

    await userEvent.click(await reachOwnedDuplicate(copy.toolbar.create));
    const consent = await screen.findByRole("alertdialog", { name: copy.owner.manage });

    expect(ownedRequests()).toHaveLength(1);
    expect(screen.getAllByRole("alertdialog", { hidden: true })).toHaveLength(1);
    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));
    expect(await screen.findByRole("heading", { name: copy.owner.heading })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: editor.createTitle })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alertdialog", { hidden: true })).not.toBeInTheDocument();
  });

  it("M14 opens no question when a duplicate has no owned match while the owner records are open", async () => {
    answerDuplicateWithoutOwnedMatch();
    renderWithProviders(
      <NuqsTestingAdapter hasMemory>
        <OwnerViewWithCreate />
      </NuqsTestingAdapter>,
    );
    const consent = await openConsent();
    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));
    await screen.findByRole("heading", { name: copy.owner.heading });

    await userEvent.click(await reachOwnedDuplicate(OWNER_VIEW_CREATE));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: editor.createTitle })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("alertdialog", { hidden: true })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: copy.owner.heading })).toBeInTheDocument();
  });

  it("opens an owned record straight in the editor, without the edit boundary", async () => {
    renderTab({ search: "" });
    const consent = await openConsent();
    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));
    await screen.findByText(OWNED_PAIR);

    await userEvent.click(screen.getByRole("button", { name: OWNED_MENU }));
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.card.actions.edit }));

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(
      screen.queryByRole("alertdialog", { name: messages.common.spoiler.editBoundary.title }),
    ).not.toBeInTheDocument();
  });
});
