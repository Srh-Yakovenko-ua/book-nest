import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeCharacterPage,
  makeEditableRelationship,
  makeRelationshipPage,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipEditorDialog } from "./relationship-editor-dialog";
import { useRelationshipAuthoring } from "./use-relationship-authoring";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copy = messages.relationships;
const editor = copy.editor;
const discardChanges = messages.common.discardChanges;

const BOOK = RELATIONSHIP_FIXTURE.book;
const GERALT = RELATIONSHIP_FIXTURE.geralt;

const BOOK_SCOPE: Extract<RelationshipScope, { kind: "book" }> = {
  bookId: BOOK.id,
  kind: "book",
};

const ROSTER_PATH = `/api/books/${BOOK.id}/characters`;

const EDITABLE_PATH = `/api/character-relationships/${RELATIONSHIP_FIXTURE.relationshipId}/edit`;

const PAIR_PATH = "/api/character-relationships";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function AuthoringPanel() {
  const authoring = useRelationshipAuthoring({ bookOptions: [BOOK], scope: BOOK_SCOPE });

  return (
    <>
      <button onClick={authoring.actions.onCreate} type="button">
        {copy.toolbar.create}
      </button>
      {authoring.dialogs}
    </>
  );
}

async function changeDraft() {
  await userEvent.click(sourceField());
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(`${GERALT.name}$`) }));
}

async function findDiscardPrompt(): Promise<HTMLElement> {
  return screen.findByRole("alertdialog", { name: messages.common.discardChanges.title });
}

function renderEditor() {
  const onClose = vi.fn<() => void>();
  renderWithProviders(
    <RelationshipEditorDialog
      bookOptions={[BOOK]}
      onClose={onClose}
      open
      scope={BOOK_SCOPE}
      target={{ mode: "create" }}
    />,
  );
  return { onClose };
}

function sourceField(): HTMLElement {
  return screen.getByRole("combobox", { name: editor.participants.source });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET" && pathname === ROSTER_PATH) {
      return Promise.resolve(
        new Response(JSON.stringify(makeCharacterPage([makeRosterCharacter(GERALT)])), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    if (method === "GET" && pathname === EDITABLE_PATH) {
      return Promise.resolve(
        new Response(JSON.stringify(makeEditableRelationship()), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    if (method === "GET" && pathname === PAIR_PATH) {
      return Promise.resolve(
        new Response(JSON.stringify(makeRelationshipPage([])), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipEditorDialog unsaved draft guard", () => {
  it("closes an untouched draft straight away", async () => {
    const { onClose } = renderEditor();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before throwing away a changed draft", async () => {
    const { onClose } = renderEditor();

    await changeDraft();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await findDiscardPrompt()).toHaveAccessibleDescription(
      messages.common.discardChanges.description,
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks the same way when the author presses Escape", async () => {
    const { onClose } = renderEditor();

    await changeDraft();
    await userEvent.keyboard("{Escape}");

    expect(await findDiscardPrompt()).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("returns to the draft untouched when the author keeps editing", async () => {
    const { onClose } = renderEditor();

    await changeDraft();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    await userEvent.click(
      within(await findDiscardPrompt()).getByRole("button", { name: discardChanges.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    expect(sourceField()).toHaveTextContent(GERALT.name);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes once the author confirms leaving the draft", async () => {
    const { onClose } = renderEditor();

    await changeDraft();
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    await userEvent.click(
      within(await findDiscardPrompt()).getByRole("button", { name: discardChanges.confirm }),
    );

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("returns focus to the button that opened the editor once leaving by Escape is confirmed", async () => {
    renderWithProviders(<AuthoringPanel />);
    const trigger = screen.getByRole("button", { name: copy.toolbar.create });

    await userEvent.click(trigger);
    await screen.findByRole("dialog", { name: editor.createTitle });
    await changeDraft();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(await findDiscardPrompt()).getByRole("button", { name: discardChanges.confirm }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("RelationshipEditorDialog description", () => {
  it("shows the create description under the title", async () => {
    renderEditor();

    const dialog = await screen.findByRole("dialog", { name: editor.createTitle });

    expect(dialog).toHaveAccessibleDescription(editor.createDescription);
    expect(within(dialog).getByText(editor.createDescription)).not.toHaveClass("sr-only");
  });

  it("shows the edit description under the title", async () => {
    renderWithProviders(
      <RelationshipEditorDialog
        bookOptions={[BOOK]}
        onClose={vi.fn()}
        open
        scope={BOOK_SCOPE}
        target={{ mode: "edit", relationshipId: RELATIONSHIP_FIXTURE.relationshipId }}
      />,
    );

    const dialog = await screen.findByRole("dialog", { name: editor.editTitle });

    expect(dialog).toHaveAccessibleDescription(editor.editDescription);
    expect(within(dialog).getByText(editor.editDescription)).not.toHaveClass("sr-only");
  });
});

describe("RelationshipEditorDialog close button", () => {
  it("names the close button in the reader's language", async () => {
    renderEditor();

    const dialog = await screen.findByRole("dialog", { name: editor.createTitle });

    expect(within(dialog).getByRole("button", { name: messages.common.close })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog focus return", () => {
  it.each([
    { button: messages.common.form.cancel, case: "Cancel" },
    { button: messages.common.close, case: "the close button" },
  ])("returns focus to the opener after $case on a clean draft", async ({ button }) => {
    renderWithProviders(<AuthoringPanel />);
    const trigger = screen.getByRole("button", { name: copy.toolbar.create });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: editor.createTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: button }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
