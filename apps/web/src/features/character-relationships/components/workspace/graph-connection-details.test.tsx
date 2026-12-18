import type { CharacterGraphEdgeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { Users } from "lucide-react";
import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type {
  RelationshipAction,
  RelationshipDeleteAction,
  RelationshipDeleteOptions,
} from "../../model/relationship-adapter";
import type { RelationshipScope } from "../../model/relationship-scope";
import type { GraphConnectionParticipants } from "./graph-connection-details";
import type { GraphPairEdgeSummaryIds } from "./graph-pair-edge-summary";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipDetails,
  makeRelationshipEdge,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphPairEdgeSummary } from "./graph-pair-edge-summary";
import { GraphPanelBackButton } from "./graph-panel-back-button";

type Connection = { caption: string; edge: CharacterGraphEdgeView; title: string };

type EdgeCard = { edge: CharacterGraphEdgeView; ids: GraphPairEdgeSummaryIds };

type PanelSetup = {
  backAction?: ReactNode;
  contentKey?: string;
  edges: readonly CharacterGraphEdgeView[];
};

const copy = messages.relationships;

const actionCopy = copy.details.actions;

const DIALOG_CONFIRM_STAND_IN = "Підтвердити у вікні видалення";

const listCopy = copy.workspace.panel.connection;

const translateWorkspace = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const BOOK_ID = RELATIONSHIP_FIXTURE.book.id;

const BOOK_SCOPE: RelationshipScope = { bookId: BOOK_ID, kind: "book" };

const CONTENT_KEY = { other: "series-reader", shown: "book-reader" } as const;

const DETAILS_ROOT = "/api/character-relationships/";

const GUARDIAN_ROLES = [copy.types.guardian_of, copy.types.ward_of];

const MASKED_EDGE = makeRelationshipGraphEdge({
  category: null,
  id: "4f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b04",
  type: null,
  typeHidden: true,
});

const OUTER_BACK_NAME = translateWorkspace("panel.backTo", { name: geralt.name });

const PAIR_TITLE = translateWorkspace("panel.connection.title", {
  source: geralt.name,
  target: ciri.name,
});

const PARTICIPANTS: GraphConnectionParticipants = {
  first: makeRelationshipGraphNode(),
  second: makeRelationshipGraphNode({ id: ciri.id, name: ciri.name }),
};

const CONNECTION = {
  ally: {
    caption: copy.categories.social,
    edge: makeRelationshipGraphEdge({
      category: "social",
      directionality: "symmetric",
      id: "4f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b01",
      type: "ally_of",
    }),
    title: copy.types.ally_of,
  },
  guardian: {
    caption: copy.categories.family,
    edge: makeRelationshipGraphEdge({
      description: RELATIONSHIP_FIXTURE.description,
      id: "4f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b02",
    }),
    title: copy.types.guardian_of,
  },
  mentor: {
    caption: copy.categories.mentorship,
    edge: makeRelationshipGraphEdge({
      category: "mentorship",
      id: "4f6a7b8c-9d0e-4f1a-8b2c-3d4e5f6a7b03",
      type: "mentor_of",
    }),
    title: copy.types.mentor_of,
  },
} satisfies Record<string, Connection>;

const { ally, guardian, mentor } = CONNECTION;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const onDelete = vi.fn<RelationshipDeleteAction>();

const onEdit = vi.fn<RelationshipAction>();

function backBar() {
  return screen.getByText(isBackBar);
}

function cardFor(connection: Connection) {
  return screen.getByRole("button", { name: `${connection.title} ${connection.caption}` });
}

function closeAutoFocus(options: RelationshipDeleteOptions): Event {
  const event = new Event("focusScope.autoFocusOnUnmount", { cancelable: true });
  options.onCloseAutoFocus(event);
  return event;
}

function connector() {
  return screen.getByText((_, element) => element?.hasAttribute("data-connector") ?? false);
}

async function deleteOpened(connection: Connection): Promise<RelationshipDeleteOptions> {
  await userEvent.click(cardFor(connection));
  await userEvent.click(await screen.findByRole("button", { name: actionCopy.delete }));
  await userEvent.click(screen.getByRole("button", { name: DIALOG_CONFIRM_STAND_IN }));
  const options = onDelete.mock.lastCall?.[1];
  if (options === undefined) throw new Error("delete was not requested with focus options");
  return options;
}

function detailsRequests(relationshipId: string): Record<string, string>[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === `${DETAILS_ROOT}${relationshipId}`)
    .map((url) => Object.fromEntries(url.searchParams));
}

function edgeSummary({ edge, ids }: EdgeCard) {
  const connection = Object.values(CONNECTION).find((entry) => entry.edge.id === edge.id);
  if (connection === undefined) return null;
  return (
    <GraphPairEdgeSummary
      caption={connection.caption}
      edge={edge}
      icon={Users}
      ids={ids}
      title={connection.title}
      toneClassName=""
    />
  );
}

function isBackBar(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-graph-panel-back-bar") ?? false;
}

function isSummaryCard(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-relationship-summary") ?? false;
}

function isSummarySides(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-relationship-summary-sides") ?? false;
}

function outerBack() {
  return <GraphPanelBackButton name={geralt.name} onBack={vi.fn()} />;
}

function pairHeader() {
  return screen.getByRole("group", { name: PAIR_TITLE });
}

function panel({ backAction, contentKey = CONTENT_KEY.shown, edges }: PanelSetup) {
  return (
    <>
      <GraphConnectionDetails
        actions={{ onDelete, onEdit }}
        backAction={backAction}
        contentKey={contentKey}
        edges={edges}
        participants={PARTICIPANTS}
        renderEdge={edgeSummary}
        scope={BOOK_SCOPE}
      />
      <button type="button">{DIALOG_CONFIRM_STAND_IN}</button>
    </>
  );
}

async function revealType() {
  await userEvent.click(await screen.findByRole("button", { name: copy.details.type.reveal }));
  const confirmation = await screen.findByRole("alertdialog");
  await userEvent.click(within(confirmation).getByRole("button", { name: copy.reveal.confirm }));
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method !== "GET" || !url.pathname.startsWith(DETAILS_ROOT)) {
      return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
    }
    const id = url.pathname.slice(DETAILS_ROOT.length);
    const relationship =
      url.searchParams.get("revealType") === "true"
        ? makeRelationshipEdge({ id })
        : makeMaskedRelationshipEdge({ id });
    const body = JSON.stringify(makeRelationshipDetails({ relationship }));
    return Promise.resolve(new Response(body, { headers: { "Content-Type": "application/json" } }));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GraphConnectionDetails with one relationship", () => {
  it("opens its details at once under the outer back action, without a list", async () => {
    renderWithProviders(panel({ backAction: outerBack(), edges: [guardian.edge] }));

    expect(await screen.findByRole("button", { name: actionCopy.edit })).toBeInTheDocument();
    expect(detailsRequests(guardian.edge.id)).toEqual([{ scope: "book", scopeId: BOOK_ID }]);
    expect(screen.getByRole("button", { name: OUTER_BACK_NAME })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: listCopy.listTitle })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: listCopy.back })).not.toBeInTheDocument();
  });
});

describe("GraphConnectionDetails side roles", () => {
  it("lists each side's name and role in the card once a masked edge is revealed", async () => {
    renderWithProviders(panel({ edges: [MASKED_EDGE] }));
    await revealType();

    const card = within(await screen.findByText(isSummaryCard));
    const sides = within(card.getByText(isSummarySides));

    expect(textsOf(sides.getAllByRole("term"))).toEqual([geralt.name, ciri.name]);
    expect(textsOf(sides.getAllByRole("definition"))).toEqual(GUARDIAN_ROLES);
  });

  it("keeps the roles of an unmasked edge in the pair header, out of the card", async () => {
    renderWithProviders(panel({ edges: [guardian.edge] }));
    await revealType();

    expect(await screen.findByText(isSummaryCard)).toBeInTheDocument();
    expect(screen.queryByText(isSummarySides)).not.toBeInTheDocument();
    expect(textsOf(within(pairHeader()).getAllByRole("definition"))).toEqual(GUARDIAN_ROLES);
  });
});

describe("GraphConnectionDetails list", () => {
  it("lists one card per relationship under a heading and a count, loading no details", () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    expect(screen.getByRole("heading", { name: listCopy.listTitle })).toBeInTheDocument();
    expect(screen.getByText(translateWorkspace("pair.count", { count: 2 }))).toBeInTheDocument();
    expect(cardFor(guardian)).toBeInTheDocument();
    expect(cardFor(ally)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("describes a card only when its relationship has a description", () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    expect(cardFor(guardian)).toHaveAccessibleDescription(RELATIONSHIP_FIXTURE.description);
    expect(cardFor(ally)).not.toHaveAttribute("aria-describedby");
  });

  it("keeps edit, delete and record numbers off the list", () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    expect(screen.queryByRole("button", { name: actionCopy.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: actionCopy.delete })).not.toBeInTheDocument();
    expect(screen.queryByText(/Запис \d/)).not.toBeInTheDocument();
  });
});

describe("GraphConnectionDetails nested details", () => {
  it("loads the details of the clicked card only", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    await userEvent.click(cardFor(ally));

    expect(await screen.findByRole("button", { name: actionCopy.edit })).toBeInTheDocument();
    expect(detailsRequests(ally.edge.id)).toEqual([{ scope: "book", scopeId: BOOK_ID }]);
    expect(detailsRequests(guardian.edge.id)).toEqual([]);
    expect(screen.queryByRole("heading", { name: listCopy.listTitle })).not.toBeInTheDocument();
  });

  it("puts focus on the back-to-list button in place of the outer back action", async () => {
    renderWithProviders(panel({ backAction: outerBack(), edges: [guardian.edge, ally.edge] }));
    expect(screen.getByRole("button", { name: OUTER_BACK_NAME })).toBeInTheDocument();

    await userEvent.click(cardFor(ally));

    expect(screen.getByRole("button", { name: listCopy.back })).toHaveFocus();
    expect(screen.queryByRole("button", { name: OUTER_BACK_NAME })).not.toBeInTheDocument();
    await screen.findByRole("button", { name: actionCopy.edit });
  });

  it("opens a card from the keyboard", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    await userEvent.tab();
    expect(cardFor(guardian)).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("button", { name: actionCopy.edit })).toBeInTheDocument();
    expect(detailsRequests(guardian.edge.id)).toEqual([{ scope: "book", scopeId: BOOK_ID }]);
  });

  it("returns to the list with focus on the card that was opened", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge, mentor.edge] }));
    await userEvent.click(cardFor(ally));

    await userEvent.click(screen.getByRole("button", { name: listCopy.back }));

    expect(cardFor(ally)).toHaveFocus();
  });

  it("hands edit and delete the id of the opened relationship", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    await userEvent.click(cardFor(ally));

    await userEvent.click(await screen.findByRole("button", { name: actionCopy.edit }));
    await userEvent.click(screen.getByRole("button", { name: actionCopy.delete }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(ally.edge.id);
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(
      ally.edge.id,
      expect.objectContaining({ onCloseAutoFocus: expect.any(Function) }),
    );
  });

  it("points the header connector along the opened relationship", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    expect(connector()).toHaveAttribute("data-connector", "neutral");

    await userEvent.click(cardFor(ally));

    expect(connector()).toHaveAttribute("data-connector", "symmetric");
    await screen.findByRole("button", { name: actionCopy.edit });
  });

  it("opens the next relationship masked after a type reveal on another one", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    await userEvent.click(cardFor(guardian));
    await userEvent.click(await screen.findByRole("button", { name: copy.details.type.reveal }));
    const confirmation = await screen.findByRole("alertdialog");
    await userEvent.click(within(confirmation).getByRole("button", { name: copy.reveal.confirm }));
    await waitFor(() =>
      expect(detailsRequests(guardian.edge.id)).toContainEqual({
        revealType: "true",
        scope: "book",
        scopeId: BOOK_ID,
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: listCopy.back }));
    await userEvent.click(cardFor(ally));

    expect(
      await screen.findByRole("button", { name: copy.details.type.reveal }),
    ).toBeInTheDocument();
    expect(detailsRequests(ally.edge.id)).toEqual([{ scope: "book", scopeId: BOOK_ID }]);
  });
});

describe("GraphConnectionDetails back bar", () => {
  it("holds the outer back action above a single relationship", async () => {
    renderWithProviders(panel({ backAction: outerBack(), edges: [guardian.edge] }));

    expect(within(backBar()).getByRole("button", { name: OUTER_BACK_NAME })).toBeInTheDocument();
    await screen.findByRole("button", { name: actionCopy.edit });
  });

  it("holds the outer back action above the list", () => {
    renderWithProviders(panel({ backAction: outerBack(), edges: [guardian.edge, ally.edge] }));

    expect(within(backBar()).getByRole("button", { name: OUTER_BACK_NAME })).toBeInTheDocument();
  });

  it("holds the back-to-list button once a card is opened", async () => {
    renderWithProviders(panel({ backAction: outerBack(), edges: [guardian.edge, ally.edge] }));

    await userEvent.click(cardFor(ally));

    expect(within(backBar()).getByRole("button", { name: listCopy.back })).toBeInTheDocument();
    await screen.findByRole("button", { name: actionCopy.edit });
  });

  it("holds the back-to-list button of an opened card without an outer back action", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));

    await userEvent.click(cardFor(ally));

    expect(within(backBar()).getByRole("button", { name: listCopy.back })).toBeInTheDocument();
    await screen.findByRole("button", { name: actionCopy.edit });
  });

  it.each([
    { backAction: undefined, label: "no back action" },
    { backAction: null, label: "an empty back action" },
  ])("adds no back bar to the list for $label", ({ backAction }) => {
    renderWithProviders(panel({ backAction, edges: [guardian.edge, ally.edge] }));

    expect(screen.queryByText(isBackBar)).not.toBeInTheDocument();
  });
});

describe("GraphConnectionDetails stale selection", () => {
  it("falls back to the list when the opened relationship leaves a larger group", async () => {
    const view = renderWithProviders(panel({ edges: [guardian.edge, ally.edge, mentor.edge] }));
    await userEvent.click(cardFor(mentor));
    await screen.findByRole("button", { name: actionCopy.edit });

    view.rerender(panel({ edges: [guardian.edge, ally.edge] }));

    expect(screen.getByText(translateWorkspace("pair.count", { count: 2 }))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: listCopy.back })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: actionCopy.edit })).not.toBeInTheDocument();
  });

  it("shows the remaining relationship when the opened one leaves a pair", async () => {
    const setup = { backAction: outerBack(), edges: [guardian.edge, ally.edge] };
    const view = renderWithProviders(panel(setup));
    await userEvent.click(cardFor(ally));
    await screen.findByRole("button", { name: actionCopy.edit });

    view.rerender(panel({ ...setup, edges: [guardian.edge] }));
    await userEvent.click(await screen.findByRole("button", { name: actionCopy.edit }));

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(guardian.edge.id);
    expect(screen.getByRole("button", { name: OUTER_BACK_NAME })).toBeInTheDocument();
  });

  it("returns to the list when the scope or reader changes", async () => {
    const view = renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    await userEvent.click(cardFor(ally));
    await screen.findByRole("button", { name: actionCopy.edit });

    view.rerender(panel({ contentKey: CONTENT_KEY.other, edges: [guardian.edge, ally.edge] }));

    expect(screen.getByRole("heading", { name: listCopy.listTitle })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: listCopy.back })).not.toBeInTheDocument();
  });
});

describe("GraphConnectionDetails focus after a delete", () => {
  it("moves focus to the first remaining card when two or more remain", async () => {
    const view = renderWithProviders(panel({ edges: [guardian.edge, ally.edge, mentor.edge] }));
    const options = await deleteOpened(ally);

    view.rerender(panel({ edges: [guardian.edge, mentor.edge] }));

    expect(closeAutoFocus(options).defaultPrevented).toBe(true);
    expect(cardFor(guardian)).toHaveFocus();
  });

  it("moves focus to the first remaining card when the delete click left focus on the page", async () => {
    const view = renderWithProviders(panel({ edges: [guardian.edge, ally.edge, mentor.edge] }));
    await userEvent.click(cardFor(ally));
    const deleteButton = await screen.findByRole("button", { name: actionCopy.delete });
    screen.getByRole("button", { name: listCopy.back }).blur();

    fireEvent.click(deleteButton);

    expect(document.body).toHaveFocus();
    const options = onDelete.mock.lastCall?.[1];
    if (options === undefined) throw new Error("delete was not requested with focus options");

    view.rerender(panel({ edges: [guardian.edge, mentor.edge] }));

    expect(closeAutoFocus(options).defaultPrevented).toBe(true);
    expect(cardFor(guardian)).toHaveFocus();
  });

  it("moves focus to the outer back action when one relationship remains", async () => {
    const setup = { backAction: outerBack(), edges: [guardian.edge, ally.edge] };
    const view = renderWithProviders(panel(setup));
    const options = await deleteOpened(ally);

    view.rerender(panel({ ...setup, edges: [guardian.edge] }));

    expect(closeAutoFocus(options).defaultPrevented).toBe(true);
    expect(screen.getByRole("button", { name: OUTER_BACK_NAME })).toHaveFocus();
  });

  it("moves focus to the pair header when one remains without a back action", async () => {
    const view = renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    const options = await deleteOpened(ally);

    view.rerender(panel({ edges: [guardian.edge] }));

    expect(closeAutoFocus(options).defaultPrevented).toBe(true);
    expect(pairHeader()).toHaveFocus();
  });

  it("leaves focus to the dialog while the delete button is still on screen", async () => {
    renderWithProviders(panel({ edges: [guardian.edge, ally.edge] }));
    const options = await deleteOpened(ally);

    expect(closeAutoFocus(options).defaultPrevented).toBe(false);
    expect(screen.getByRole("button", { name: DIALOG_CONFIRM_STAND_IN })).toHaveFocus();
  });
});
