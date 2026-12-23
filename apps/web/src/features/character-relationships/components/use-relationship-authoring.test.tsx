import "@testing-library/jest-dom/vitest";

import type {
  CharacterRelationshipDetailsView,
  CharacterRelationshipListItemView,
} from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeEditableRelationship,
  makeMaskedRelationshipEdge,
  makeRelationshipBookState,
  makeRelationshipListItem,
  makeRelationshipPage,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipList } from "./relationship-list";
import { useRelationshipAuthoring } from "./use-relationship-authoring";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copy = messages.relationships;
const editor = copy.editor;

const BOOK = RELATIONSHIP_FIXTURE.book;
const RELATIONSHIP_ID = RELATIONSHIP_FIXTURE.relationshipId;

const BOOK_SCOPE: Extract<RelationshipScope, { kind: "book" }> = {
  bookId: BOOK.id,
  kind: "book",
};

const PATHS = {
  bookState: `/api/character-relationships/${RELATIONSHIP_ID}/books/${BOOK.id}`,
  editable: `/api/character-relationships/${RELATIONSHIP_ID}/edit`,
  list: "/api/character-relationships",
  relationship: `/api/character-relationships/${RELATIONSHIP_ID}`,
} as const;

const REMOVE_BOOK_STATE_TITLE = copy.removeBookStateDialog.confirmTitle;

const MENU_LABEL = copy.card.actions.menu
  .replace("{source}", RELATIONSHIP_FIXTURE.geralt.name)
  .replace("{target}", RELATIONSHIP_FIXTURE.ciri.name);

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let listItems: CharacterRelationshipListItemView[];
let stored: CharacterRelationshipDetailsView;

function DeleteActionPanel({ onCloseAutoFocus }: { onCloseAutoFocus: (event: Event) => void }) {
  const authoring = useRelationshipAuthoring({ bookOptions: [BOOK], scope: BOOK_SCOPE });

  return (
    <>
      <button
        onClick={() => authoring.actions.onDelete(RELATIONSHIP_ID, { onCloseAutoFocus })}
        type="button"
      >
        {copy.card.actions.delete}
      </button>
      {authoring.dialogs}
    </>
  );
}

function deleteRequestsTo(path: string): number {
  return fetchMock.mock.calls.filter(
    ([input, init]) =>
      (init?.method ?? "GET").toUpperCase() === "DELETE" &&
      new URL(String(input), "http://localhost").pathname === path,
  ).length;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function listRequests(): number {
  return fetchMock.mock.calls.filter(([input, init]) => {
    const url = new URL(String(input), "http://localhost");
    return (
      (init?.method ?? "GET").toUpperCase() === "GET" &&
      url.pathname === PATHS.list &&
      !url.searchParams.has("otherCharacterId")
    );
  }).length;
}

async function openCardAction(action: string) {
  await userEvent.click(await screen.findByRole("button", { name: MENU_LABEL }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
}

function RelationshipsPanel() {
  const authoring = useRelationshipAuthoring({ bookOptions: [BOOK], scope: BOOK_SCOPE });

  return (
    <NuqsTestingAdapter hasMemory>
      <RelationshipList
        onDelete={authoring.actions.onDelete}
        onEdit={authoring.actions.onEdit}
        onOpen={vi.fn()}
        onRemoveBookDetails={authoring.actions.onRemoveBookDetails}
        scope={BOOK_SCOPE}
      />
      {authoring.dialogs}
    </NuqsTestingAdapter>
  );
}

function requestsTo(path: string): number {
  return fetchMock.mock.calls.filter(
    ([input, init]) =>
      (init?.method ?? "GET").toUpperCase() === "GET" &&
      new URL(String(input), "http://localhost").pathname === path,
  ).length;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  listItems = [makeRelationshipListItem()];
  stored = makeEditableRelationship();

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET" && pathname === PATHS.list) {
      return Promise.resolve(jsonResponse(makeRelationshipPage(listItems)));
    }
    if (method === "GET" && pathname === PATHS.editable) {
      return Promise.resolve(jsonResponse(stored));
    }
    if (method === "DELETE" && pathname === PATHS.relationship) {
      listItems = [];
      return Promise.resolve(jsonResponse({ bookStateCount: 1, id: RELATIONSHIP_ID }));
    }
    if (method === "DELETE" && pathname === PATHS.bookState) {
      stored = { ...stored, bookStates: [] };
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useRelationshipAuthoring with the relationship list", () => {
  it("reads the authoring view only once the editor opens from a card", async () => {
    renderWithProviders(<RelationshipsPanel />);

    expect(await screen.findByRole("button", { name: MENU_LABEL })).toBeInTheDocument();
    expect(requestsTo(PATHS.editable)).toBe(0);
    await openCardAction(copy.card.actions.edit);

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(PATHS.editable)).toBe(1));
  });

  it("drops a deleted relationship from the list", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await openCardAction(copy.card.actions.delete);
    const dialog = await screen.findByRole("alertdialog", { name: copy.deleteDialog.confirmTitle });
    await userEvent.click(
      within(dialog).getByRole("button", { name: copy.deleteDialog.confirmAction }),
    );

    expect(
      await screen.findByRole("heading", { name: copy.list.empty.book.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: MENU_LABEL })).not.toBeInTheDocument();
  });

  it("refreshes the list after one book's details are removed in the editor", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await openCardAction(copy.card.actions.edit);
    await userEvent.click(await screen.findByRole("button", { name: editor.book.remove }));
    const confirmation = await screen.findByRole("alertdialog", {
      name: REMOVE_BOOK_STATE_TITLE,
    });
    expect(listRequests()).toBe(1);
    await userEvent.click(
      within(confirmation).getByRole("button", { name: copy.removeBookStateDialog.confirmAction }),
    );

    await waitFor(() => expect(listRequests()).toBe(2));
    expect(await screen.findByText(editor.book.noState)).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
  });
});

describe("useRelationshipAuthoring book details removal from the card menu", () => {
  it("offers the removal between the edit and the global delete when the book owns the state", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await userEvent.click(await screen.findByRole("button", { name: MENU_LABEL }));
    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "Редагувати зв’язок",
      "Прибрати подробиці з цієї книги",
      "Видалити зв’язок усюди",
    ]);
  });

  it.each([
    {
      case: "inherited from another book",
      effectiveState: makeRelationshipBookState({
        bookId: "3c1b2a4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
        bookTitle: "Меч призначення",
      }),
    },
    { case: "missing", effectiveState: null },
  ])("hides the removal when the state is $case", async ({ effectiveState }) => {
    listItems = [makeRelationshipListItem({ effectiveState })];
    renderWithProviders(<RelationshipsPanel />);

    await userEvent.click(await screen.findByRole("button", { name: MENU_LABEL }));
    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "Редагувати зв’язок",
      "Видалити зв’язок усюди",
    ]);
  });

  it("opens the confirmation named after the book", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await openCardAction(copy.card.actions.removeBookDetails);

    expect(
      await screen.findByRole("alertdialog", { name: REMOVE_BOOK_STATE_TITLE }),
    ).toBeInTheDocument();
    expect(deleteRequestsTo(PATHS.bookState)).toBe(0);
  });

  it("sends one book details removal when the confirmation is clicked twice", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await openCardAction(copy.card.actions.removeBookDetails);
    const dialog = await screen.findByRole("alertdialog", { name: REMOVE_BOOK_STATE_TITLE });
    await userEvent.dblClick(
      within(dialog).getByRole("button", { name: copy.removeBookStateDialog.confirmAction }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteRequestsTo(PATHS.bookState)).toBe(1);
    expect(deleteRequestsTo(PATHS.relationship)).toBe(0);
  });
});

describe("useRelationshipAuthoring delete options", () => {
  it("hands the caller's close focus handler to the delete dialog", async () => {
    const onCloseAutoFocus = vi.fn<(event: Event) => void>();
    renderWithProviders(<DeleteActionPanel onCloseAutoFocus={onCloseAutoFocus} />);

    await userEvent.click(screen.getByRole("button", { name: copy.card.actions.delete }));
    const dialog = await screen.findByRole("alertdialog", { name: copy.deleteDialog.confirmTitle });
    expect(onCloseAutoFocus).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(onCloseAutoFocus).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("useRelationshipAuthoring orphaned draft guard entry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, "");
  });

  it("steps back once when it mounts on an entry carrying the draft guard marker", async () => {
    window.history.replaceState({ closeGuard: true }, "");
    const historyBack = vi.spyOn(window.history, "back").mockImplementation(() => undefined);

    renderWithProviders(<RelationshipsPanel />);

    expect(await screen.findByRole("button", { name: MENU_LABEL })).toBeInTheDocument();
    expect(historyBack).toHaveBeenCalledOnce();
  });

  it("stays when it mounts on an entry without the draft guard marker", async () => {
    window.history.replaceState(null, "");
    const historyBack = vi.spyOn(window.history, "back").mockImplementation(() => undefined);

    renderWithProviders(<RelationshipsPanel />);

    expect(await screen.findByRole("button", { name: MENU_LABEL })).toBeInTheDocument();
    expect(historyBack).not.toHaveBeenCalled();
  });
});

describe("useRelationshipAuthoring edit boundary", () => {
  beforeEach(() => {
    listItems = [makeRelationshipListItem({ relationship: makeMaskedRelationshipEdge() })];
  });

  it("W59 asks before the editor of a relationship with hidden values and reads nothing yet", async () => {
    renderWithProviders(<RelationshipsPanel />);

    await openCardAction(copy.card.actions.edit);

    expect(
      await screen.findByRole("alertdialog", { name: messages.common.spoiler.editBoundary.title }),
    ).toHaveTextContent(messages.common.spoiler.editBoundary.description);
    expect(screen.queryByRole("dialog", { name: editor.editTitle })).not.toBeInTheDocument();
    expect(requestsTo(PATHS.editable)).toBe(0);
  });

  it("returns focus to the row's actions menu when the boundary is cancelled", async () => {
    renderWithProviders(<RelationshipsPanel />);
    await openCardAction(copy.card.actions.edit);
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: MENU_LABEL })).toHaveFocus());
    expect(requestsTo(PATHS.editable)).toBe(0);
  });

  it("opens the editor and reads the authoring view only after the reader confirms", async () => {
    renderWithProviders(<RelationshipsPanel />);
    await openCardAction(copy.card.actions.edit);
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.spoiler.editBoundary.confirm }),
    );

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(PATHS.editable)).toBe(1));
  });

  it("returns focus to the row's actions menu when the editor opened past the boundary is cancelled", async () => {
    renderWithProviders(<RelationshipsPanel />);
    await openCardAction(copy.card.actions.edit);
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });
    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.spoiler.editBoundary.confirm }),
    );
    const editDialog = await screen.findByRole("dialog", { name: editor.editTitle });

    await userEvent.click(
      await within(editDialog).findByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: MENU_LABEL })).toHaveFocus());
  });
});

describe("useRelationshipAuthoring editor return focus", () => {
  it("returns focus to the row's actions menu when the editor is cancelled clean", async () => {
    renderWithProviders(<RelationshipsPanel />);
    await openCardAction(copy.card.actions.edit);
    const editDialog = await screen.findByRole("dialog", { name: editor.editTitle });

    await userEvent.click(
      await within(editDialog).findByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: MENU_LABEL })).toHaveFocus());
  });
});
