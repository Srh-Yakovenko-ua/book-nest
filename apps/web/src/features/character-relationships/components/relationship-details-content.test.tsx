import type {
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeRelationshipEdgeView,
} from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type {
  RelationshipAction,
  RelationshipActions,
  RelationshipEditAction,
} from "../model/relationship-adapter";
import type { RelationshipScope } from "../model/relationship-scope";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipBookState,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipDetailsContent } from "./relationship-details-content";

type DetailsReply = (url: URL) => Promise<Response>;

const copy = messages.relationships;

const history = copy.details.history;

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const BOOK_ID = RELATIONSHIP_FIXTURE.book.id;

const BOOK_SCOPE: RelationshipScope = { bookId: BOOK_ID, kind: "book" };

const DETAILS_ROOT = "/api/character-relationships/";

const GUARDIAN_AND_WARD = "Опікун і підопічна";

const HIDDEN_RECORD = makeRelationshipBookState({ description: null, descriptionHidden: true });

const KIN_ROLE = { daughter: "Донька", father: "Батько" } as const;

const PARTICIPANTS: RelationshipPanelParticipants = {
  first: { gender: "male", id: geralt.id },
  second: { gender: "female", id: ciri.id },
};

const RELATIONSHIP_ID = { first: RELATIONSHIP_FIXTURE.relationshipId, second: "rel-2" } as const;

const SERIES_SCOPE: RelationshipScope = {
  contextBookId: null,
  kind: "series",
  seriesId: "5e5e5e5e-0000-4000-8000-000000000005",
};

const STEP_FAMILY = {
  alicent: makeRelationshipParticipant({
    gender: "female",
    id: "alicent-hightower",
    name: "Alicent Hightower",
  }),
  labels: { sourceLabel: "Королева-мачуха", targetLabel: "Спадкоємиця Залізного трону" },
  rhaenyra: makeRelationshipParticipant({
    gender: "female",
    id: "rhaenyra-targaryen",
    name: "Rhaenyra Targaryen",
  }),
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToDetails: DetailsReply;

function detailsParams(relationshipId: string): Record<string, string>[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === `${DETAILS_ROOT}${relationshipId}`)
    .map((url) => Object.fromEntries(url.searchParams));
}

function dialogFor(scope: RelationshipScope) {
  return (
    <RelationshipDetailsContent actions={{}} relationshipId={RELATIONSHIP_ID.first} scope={scope} />
  );
}

function isSummaryCard(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-relationship-summary") ?? false;
}

function isSummarySides(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-relationship-summary-sides") ?? false;
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function panelFor(
  relationshipId: string,
  actions: RelationshipActions = {},
  scope: RelationshipScope = BOOK_SCOPE,
) {
  return (
    <RelationshipDetailsContent
      actions={actions}
      key={relationshipId}
      layout="panel"
      participants={PARTICIPANTS}
      relationshipId={relationshipId}
      scope={scope}
    />
  );
}

function panelWithSideRoles() {
  return (
    <RelationshipDetailsContent
      actions={{}}
      layout="panel"
      participants={PARTICIPANTS}
      relationshipId={RELATIONSHIP_ID.first}
      scope={BOOK_SCOPE}
      showSideRoles
    />
  );
}

async function revealType() {
  await userEvent.click(await screen.findByRole("button", { name: copy.details.type.reveal }));
  await screen.findByRole("heading", { level: 3, name: GUARDIAN_AND_WARD });
}

function serverDetails(url: URL): CharacterRelationshipSafeDetailsView {
  const id = url.pathname.slice(DETAILS_ROOT.length);
  const isTypeRevealed = url.searchParams.get("revealType") === "true";
  return makeRelationshipDetails({
    relationship: isTypeRevealed
      ? makeRelationshipEdge({ id })
      : makeMaskedRelationshipEdge({ id }),
  });
}

function stepEdge(overrides: Partial<SafeRelationshipEdgeView> = {}): SafeRelationshipEdgeView {
  return makeRelationshipEdge({
    source: STEP_FAMILY.alicent,
    target: STEP_FAMILY.rhaenyra,
    type: "step_parent_of",
    ...overrides,
  });
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

function underRolesHeading(...lines: string[]): RegExp {
  return new RegExp(`${copy.details.labels}.*${lines.join("\\s*")}`);
}

beforeEach(() => {
  respondToDetails = (url) => json(serverDetails(url));

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method === "GET" && url.pathname.startsWith(DETAILS_ROOT)) return respondToDetails(url);
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipDetailsContent panel loading", () => {
  it("shows a busy status while the relationship loads", () => {
    respondToDetails = () => new Promise<Response>(() => undefined);

    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(copy.details.loading);
    expect(status).toHaveAttribute("aria-busy", "true");
  });

  it("offers a retry when loading fails and shows the relationship after it", async () => {
    respondToDetails = () => json({ message: "boom" }, 500);
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.details.error.title);
    respondToDetails = (url) => json(serverDetails(url));
    await userEvent.click(within(alert).getByRole("button", { name: copy.details.error.retry }));

    expect(await screen.findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
  });

  it("says the relationship is unavailable, without a retry, once it is gone", async () => {
    respondToDetails = () => json({ message: "Not found" }, 404);

    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    expect(await screen.findByText(copy.details.notAvailable.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.details.error.retry }),
    ).not.toBeInTheDocument();
  });
});

describe("RelationshipDetailsContent panel type reveal", () => {
  it("keeps the participant block of the dialog out of the panel", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    expect(await screen.findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(screen.queryByText(geralt.name)).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: copy.directionality.hidden })).not.toBeInTheDocument();
    await revealType();

    expect(screen.queryByText(geralt.name)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: copy.directionality.directed }),
    ).not.toBeInTheDocument();
  });

  it("W14 titles the pair as soon as the reader shows the type, without a confirmation", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    await userEvent.click(await screen.findByRole("button", { name: copy.details.type.reveal }));

    expect(
      await screen.findByRole("heading", { level: 3, name: GUARDIAN_AND_WARD }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(detailsParams(RELATIONSHIP_ID.first).at(-1)).toEqual({
      revealType: "true",
      scope: "book",
      scopeId: BOOK_ID,
    });
  });

  it("moves focus to Hide relationship type once the type shows and announces it", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    await revealType();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.details.type.hide })).toHaveFocus(),
    );
    expect(await screen.findByText(messages.common.spoiler.revealed)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("masks the pair again on Hide and moves focus back to Show", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));
    await revealType();

    await userEvent.click(screen.getByRole("button", { name: copy.details.type.hide }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: copy.details.type.reveal })).toHaveFocus(),
    );
    expect(
      screen.queryByRole("heading", { level: 3, name: GUARDIAN_AND_WARD }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText(messages.common.spoiler.concealed)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("opens the next relationship masked after a type reveal on the previous one", async () => {
    const view = renderWithProviders(panelFor(RELATIONSHIP_ID.first));
    await revealType();

    view.rerender(panelFor(RELATIONSHIP_ID.second));

    expect(
      await screen.findByRole("button", { name: copy.details.type.reveal }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: GUARDIAN_AND_WARD }),
    ).not.toBeInTheDocument();
    expect(detailsParams(RELATIONSHIP_ID.second)).toEqual([{ scope: "book", scopeId: BOOK_ID }]);
  });
});

describe("RelationshipDetailsContent panel side roles", () => {
  it("lists each side's name with its role in the card of a revealed directed pair", async () => {
    respondToDetails = () =>
      json(
        makeRelationshipDetails({
          relationship: makeRelationshipEdge({ type: "biological_parent_of" }),
        }),
      );
    renderWithProviders(panelWithSideRoles());

    const card = within(await screen.findByText(isSummaryCard));
    const sides = within(card.getByText(isSummarySides));

    expect(textsOf(sides.getAllByRole("term"))).toEqual([geralt.name, ciri.name]);
    expect(textsOf(sides.getAllByRole("definition"))).toEqual([KIN_ROLE.father, KIN_ROLE.daughter]);
  });

  it("keeps the names and roles behind the spoiler gate while the type is hidden", async () => {
    renderWithProviders(panelWithSideRoles());

    expect(await screen.findByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(screen.queryByText(isSummarySides)).not.toBeInTheDocument();
    expect(screen.queryByText(geralt.name)).not.toBeInTheDocument();
  });
});

describe("RelationshipDetailsContent dialog roles", () => {
  it("lists both roles under the roles heading, each followed by its legacy note", async () => {
    respondToDetails = () =>
      json(makeRelationshipDetails({ relationship: stepEdge(STEP_FAMILY.labels) }));
    renderWithProviders(dialogFor(BOOK_SCOPE));

    const details = await screen.findByRole("region", { name: copy.details.title });
    expect(details).toHaveTextContent(
      underRolesHeading("Alicent Hightower — мачуха", "Alicent Hightower: Королева-мачуха"),
    );
    expect(details).toHaveTextContent(
      underRolesHeading(
        "Rhaenyra Targaryen — падчерка",
        "Rhaenyra Targaryen: Спадкоємиця Залізного трону",
      ),
    );
  });

  it("lists the role of the profile character too, not only the other one", async () => {
    respondToDetails = () => json(makeRelationshipDetails({ relationship: stepEdge() }));
    renderWithProviders(
      dialogFor({ characterId: STEP_FAMILY.alicent.id, contextBookId: null, kind: "character" }),
    );

    const details = await screen.findByRole("region", { name: copy.details.title });
    expect(details).toHaveTextContent(underRolesHeading("Rhaenyra Targaryen — падчерка"));
    expect(details).toHaveTextContent(underRolesHeading("Alicent Hightower — мачуха"));
  });

  it("names both roles in neutral words when the participants have no gender", async () => {
    respondToDetails = () =>
      json(
        makeRelationshipDetails({
          relationship: stepEdge({
            source: makeRelationshipParticipant({
              id: STEP_FAMILY.alicent.id,
              name: STEP_FAMILY.alicent.name,
            }),
            target: makeRelationshipParticipant({
              id: STEP_FAMILY.rhaenyra.id,
              name: STEP_FAMILY.rhaenyra.name,
            }),
          }),
        }),
      );
    renderWithProviders(dialogFor(BOOK_SCOPE));

    const details = await screen.findByRole("region", { name: copy.details.title });
    expect(details).toHaveTextContent(underRolesHeading("Alicent Hightower — вітчим чи мачуха"));
    expect(details).toHaveTextContent(
      underRolesHeading("Rhaenyra Targaryen — пасинок чи падчерка"),
    );
  });

  it.each([
    { type: null, typeState: "withheld" },
    { type: "step_parent_of", typeState: "still attached" },
  ] as const)(
    "keeps the spoiler gate and shows no role or legacy note when the hidden type is $typeState",
    async ({ type }) => {
      respondToDetails = () =>
        json(
          makeRelationshipDetails({
            relationship: makeMaskedRelationshipEdge({
              ...STEP_FAMILY.labels,
              source: STEP_FAMILY.alicent,
              target: STEP_FAMILY.rhaenyra,
              type,
            }),
          }),
        );
      renderWithProviders(dialogFor(BOOK_SCOPE));

      const details = await screen.findByRole("region", { name: copy.details.title });
      expect(within(details).getByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: copy.details.labels })).not.toBeInTheDocument();
      expect(details).not.toHaveTextContent(/мачуха|падчерка|Спадкоємиця Залізного трону/);
    },
  );
});

describe("RelationshipDetailsContent dialog state", () => {
  it("shows the current state section when the effective state has a status", async () => {
    const effectiveState = makeRelationshipBookState({ status: "ended" });
    respondToDetails = () => json(makeRelationshipDetails({ effectiveState }));
    renderWithProviders(dialogFor(BOOK_SCOPE));

    expect(
      await screen.findByRole("heading", { level: 3, name: copy.details.state }),
    ).toBeInTheDocument();
  });

  it("leaves the current state section out when the effective state has no status", async () => {
    const effectiveState = makeRelationshipBookState({ status: null });
    respondToDetails = () => json(makeRelationshipDetails({ effectiveState }));
    renderWithProviders(dialogFor(BOOK_SCOPE));

    await screen.findByRole("region", { name: copy.details.title });
    expect(screen.queryByRole("heading", { name: copy.details.state })).not.toBeInTheDocument();
  });
});

describe("RelationshipDetailsContent panel history", () => {
  it("falls back to the effective state as the only book record", async () => {
    const details = makeRelationshipDetails({
      effectiveState: makeRelationshipBookState({
        bookTitle: RELATIONSHIP_FIXTURE.secondBook.title,
      }),
      history: [],
    });
    respondToDetails = () => json(details);

    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    expect(
      await screen.findByRole("heading", { level: 3, name: history.bookHeading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: RELATIONSHIP_FIXTURE.secondBook.title }),
    ).toBeInTheDocument();
  });

  it("shows no history without records or an effective state", async () => {
    respondToDetails = () => json(makeRelationshipDetails({ effectiveState: null, history: [] }));

    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    expect(
      await screen.findByRole("heading", { level: 3, name: GUARDIAN_AND_WARD }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: history.bookHeading })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: history.timelineHeading }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(history.empty)).not.toBeInTheDocument();
  });

  it("W93 reveals the description of the record the reader shows, at once", async () => {
    const revealedRecord = {
      ...HIDDEN_RECORD,
      description: RELATIONSHIP_FIXTURE.description,
      descriptionHidden: false,
    };
    respondToDetails = (url) => {
      const revealedId = url.searchParams.get("revealDescriptionBookStateId");
      const record = revealedId === HIDDEN_RECORD.id ? revealedRecord : HIDDEN_RECORD;
      return json(makeRelationshipDetails({ effectiveState: null, history: [record] }));
    };
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    await userEvent.click(await screen.findByRole("button", { name: history.revealDescription }));

    expect(await screen.findByText(RELATIONSHIP_FIXTURE.description)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(detailsParams(RELATIONSHIP_ID.first).at(-1)).toEqual({
      revealDescriptionBookStateId: HIDDEN_RECORD.id,
      scope: "book",
      scopeId: BOOK_ID,
    });
  });
});

describe("RelationshipDetailsContent panel state label", () => {
  beforeEach(() => {
    respondToDetails = () => json(makeRelationshipDetails());
  });

  it("names the state after the book inside a book", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    expect(
      await screen.findByRole("heading", { level: 4, name: copy.details.stateInBook }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.details.state })).not.toBeInTheDocument();
  });

  it("names the state as current outside a single book", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first, {}, SERIES_SCOPE));

    expect(
      await screen.findByRole("heading", { level: 4, name: copy.details.state }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.details.stateInBook }),
    ).not.toBeInTheDocument();
  });
});

describe("RelationshipDetailsContent panel actions", () => {
  it("shows no edit or delete action without callbacks", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first));

    await screen.findByText(copy.details.type.hiddenTitle);
    expect(
      screen.queryByRole("button", { name: copy.details.actions.edit }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.details.actions.delete }),
    ).not.toBeInTheDocument();
  });

  it("offers only the action the map provides", async () => {
    renderWithProviders(panelFor(RELATIONSHIP_ID.first, { onEdit: vi.fn<RelationshipAction>() }));

    expect(
      await screen.findByRole("button", { name: copy.details.actions.edit }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.details.actions.delete }),
    ).not.toBeInTheDocument();
  });

  it("hands edit and delete the id of the relationship on screen, edit flagged as hidden", async () => {
    const onDelete = vi.fn<RelationshipAction>();
    const onEdit = vi.fn<RelationshipEditAction>();
    renderWithProviders(panelFor(RELATIONSHIP_ID.second, { onDelete, onEdit }));

    await userEvent.click(await screen.findByRole("button", { name: copy.details.actions.edit }));
    await userEvent.click(screen.getByRole("button", { name: copy.details.actions.delete }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(RELATIONSHIP_ID.second, {
      hasHiddenValues: true,
    });
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(RELATIONSHIP_ID.second);
  });

  it("flags edit as hidden when only a book description is hidden", async () => {
    respondToDetails = () =>
      json(makeRelationshipDetails({ effectiveState: null, history: [HIDDEN_RECORD] }));
    const onEdit = vi.fn<RelationshipEditAction>();
    renderWithProviders(panelFor(RELATIONSHIP_ID.first, { onEdit }));

    await userEvent.click(await screen.findByRole("button", { name: copy.details.actions.edit }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(RELATIONSHIP_ID.first, {
      hasHiddenValues: true,
    });
  });

  it("tells edit nothing is hidden when the type and every description are visible", async () => {
    respondToDetails = () => json(makeRelationshipDetails());
    const onEdit = vi.fn<RelationshipEditAction>();
    renderWithProviders(panelFor(RELATIONSHIP_ID.first, { onEdit }));

    await userEvent.click(await screen.findByRole("button", { name: copy.details.actions.edit }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(RELATIONSHIP_ID.first, {
      hasHiddenValues: false,
    });
  });
});
