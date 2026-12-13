import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";

import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import { useRelationshipListAuthoring } from "@/features/character-relationships";
import {
  makeCharacterPage,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "@/features/character-relationships/model/relationships.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { characterKeys } from "../api/character-keys";
import { makeBookCharacterSummary } from "../model/characters.fixtures";
import { CharacterBookAddMenu } from "./character-book-add-menu";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const { book: OTHER_BOOK, ciri: CIRI, geralt, secondBook: BOOK } = RELATIONSHIP_FIXTURE;
const GERALT = { avatarUrl: null, ...geralt };

const add = messages.characters.page.hub.books.add;
const factForm = messages.characters.facts.form;
const noteForm = messages.notes.form;
const relationshipEditor = messages.relationships.editor;

const RELATIONSHIP_ITEM = new RegExp(`^${add.relationship}`, "u");

const PATHS = {
  book: `/api/books/${BOOK.id}`,
  chapters: `/api/books/${BOOK.id}/chapters`,
  characterCount: `/api/books/${BOOK.id}/character-summary`,
  customTypes: "/api/character-relationship-custom-types",
  roster: `/api/books/${BOOK.id}/characters`,
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToCharacterCount: () => Promise<Response>;

function addButton(): HTMLElement {
  return screen.getByRole("button", { name: add.action });
}

function AddMenuHarness() {
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);
  const { actions, dialogs } = useRelationshipListAuthoring({
    bookOptions: [OTHER_BOOK, BOOK],
    fallbackFocusRef,
    focusCharacter: GERALT,
    scope: { characterId: GERALT.id, contextBookId: BOOK.id, kind: "character" },
  });

  return (
    <>
      <button ref={fallbackFocusRef} type="button">
        Вкладки персонажа
      </button>
      <CharacterBookAddMenu
        book={BOOK}
        characterId={GERALT.id}
        fallbackFocusRef={fallbackFocusRef}
        noteContext={{
          character: GERALT,
          scope: {
            books: [OTHER_BOOK, BOOK].map((book) => ({ author: null, cover: null, ...book })),
            kind: "global",
          },
        }}
        onAddRelationship={actions.onCreate}
      />
      {dialogs}
    </>
  );
}

async function chooseContent(content: string) {
  await userEvent.click(addButton());
  await userEvent.click(await screen.findByRole("menuitem", { name: content }));
}

function failedResponse(): Promise<Response> {
  return jsonResponse({ message: "boom" }, 500);
}

function jsonResponse(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function respondToFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(String(input), "http://localhost");
  const route = `${(init?.method ?? "GET").toUpperCase()} ${pathname}`;
  switch (route) {
    case `GET ${PATHS.book}`:
      return jsonResponse(makeBookDetailsView(BOOK));
    case `GET ${PATHS.chapters}`:
      return jsonResponse({ chapters: [] });
    case `GET ${PATHS.characterCount}`:
      return respondToCharacterCount();
    case `GET ${PATHS.customTypes}`:
      return jsonResponse(makeCharacterPage([]));
    case `GET ${PATHS.roster}`:
      return jsonResponse(makeCharacterPage([geralt, CIRI].map(makeRosterCharacter)));
    default:
      return Promise.reject(new Error(`unexpected fetch: ${route}`));
  }
}

function serveCharacterCount(totalVisibleCharacters: number) {
  respondToCharacterCount = () =>
    jsonResponse(makeBookCharacterSummary({ bookId: BOOK.id, totalVisibleCharacters }));
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  serveCharacterCount(2);

  fetchMock.mockReset();
  fetchMock.mockImplementation(respondToFetch);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterBookAddMenu forms", () => {
  it("offers a fact, a note and a relationship", async () => {
    renderWithProviders(<AddMenuHarness />);

    await userEvent.click(addButton());

    expect(await screen.findAllByRole("menuitem")).toHaveLength(3);
    expect(screen.getByRole("menuitem", { name: add.fact })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: add.note })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: add.relationship })).toBeInTheDocument();
  });

  it("starts a fact in this book without asking for one", async () => {
    renderWithProviders(<AddMenuHarness />);

    await chooseContent(add.fact);

    const form = await screen.findByRole("dialog", { name: factForm.createTitle });
    expect(
      within(form).getByText(factForm.bookCaption.replace("{title}", BOOK.title)),
    ).toBeInTheDocument();
    expect(within(form).queryByRole("combobox", { name: factForm.book })).not.toBeInTheDocument();
  });

  it("starts a note in this book without asking for one", async () => {
    renderWithProviders(<AddMenuHarness />);

    await chooseContent(add.note);

    const form = await screen.findByRole("dialog", { name: noteForm.createTitle });
    const linkedBook = within(form).getByRole("group", { name: noteForm.entityLabel.book });
    expect(linkedBook).toHaveTextContent(BOOK.title);
    expect(linkedBook).not.toHaveTextContent(OTHER_BOOK.title);
  });

  it.each([
    { content: add.fact, title: factForm.createTitle },
    { content: add.note, title: noteForm.createTitle },
    { content: add.relationship, title: relationshipEditor.createTitle },
  ])("returns focus to the add button once «$title» is closed", async ({ content, title }) => {
    renderWithProviders(<AddMenuHarness />);
    await chooseContent(content);
    await screen.findByRole("dialog", { name: title });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(addButton()).toHaveFocus());
  });

  it("opens no form and keeps focus on the add button when the menu is dismissed", async () => {
    renderWithProviders(<AddMenuHarness />);
    await userEvent.click(addButton());
    await screen.findByRole("menuitem", { name: add.fact });

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await waitFor(() => expect(addButton()).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("CharacterBookAddMenu relationship requirements", () => {
  it("links the characters of a book without another character and explains why", async () => {
    serveCharacterCount(1);
    renderWithProviders(<AddMenuHarness />);

    await userEvent.click(addButton());

    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: RELATIONSHIP_ITEM })).toHaveAttribute(
        "href",
        `/books/${BOOK.id}?tab=characters`,
      ),
    );
    expect(screen.getByRole("menuitem", { name: RELATIONSHIP_ITEM })).toHaveTextContent(
      add.needsAnotherCharacter,
    );
  });

  it.each([
    {
      name: "the book has two characters",
      respond: () => serveCharacterCount(2),
      status: "success",
    },
    {
      name: "the characters are still being counted",
      respond: () => {
        respondToCharacterCount = () => new Promise<Response>(() => {});
      },
      status: "pending",
    },
    {
      name: "the characters could not be counted",
      respond: () => {
        respondToCharacterCount = failedResponse;
      },
      status: "error",
    },
  ])("offers the relationship form while $name", async ({ respond, status }) => {
    respond();
    const { queryClient } = renderWithProviders(<AddMenuHarness />);
    await waitFor(() =>
      expect(queryClient.getQueryState(characterKeys.bookSummary(BOOK.id, {}))?.status).toBe(
        status,
      ),
    );

    await userEvent.click(addButton());

    expect(await screen.findByRole("menuitem", { name: add.relationship })).not.toHaveAttribute(
      "href",
    );
    expect(screen.queryByText(add.needsAnotherCharacter)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: add.relationship }));
    expect(
      await screen.findByRole("dialog", { name: relationshipEditor.createTitle }),
    ).toBeInTheDocument();
  });
});
