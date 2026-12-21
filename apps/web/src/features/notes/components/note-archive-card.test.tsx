import "@testing-library/jest-dom/vitest";

import type { NoteView } from "@app/shared";
import type { ComponentProps } from "react";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stubTextMetrics } from "@/features/quotes/model/quotes.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { NoteCardLayout } from "./note-card-layout";

import { makeBookNote, makeSeriesNote, NOTE_FIXTURE } from "../model/notes.fixtures";
import { NoteArchiveCard } from "./note-archive-card";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

type CharacterViewport = "phone" | "wide";

const spoilerCopy = messages.common.spoiler;

const fetchMock = vi.fn();

const NOTE_DELETION_RECEIPT = {
  deletedAt: "2026-12-19T10:00:00.000Z",
  noteId: "note-1",
  purgeAt: "2027-01-18T10:00:00.000Z",
};

let restoreMetrics: () => void = () => undefined;

function characterList() {
  return within(screen.getByRole("list", { name: messages.notes.characters.listLabel }));
}

function charactersShownAt(viewport: CharacterViewport) {
  const items = characterList()
    .getAllByRole("listitem")
    .filter((item) => isShownAt(item, viewport));
  return {
    avatars: items.filter((item) => within(item).queryByRole("link") !== null).length,
    counters: items.flatMap((item) =>
      within(item)
        .queryAllByRole("button")
        .map((button) => button.textContent),
    ),
  };
}

function clampEverything() {
  restoreMetrics = stubTextMetrics({ clientHeight: 100, scrollHeight: 500 });
}

function inDocumentOrder(parts: Record<string, HTMLElement>): string[] {
  return Object.entries(parts)
    .sort(([, left], [, right]) =>
      (left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING) === 0 ? 1 : -1,
    )
    .map(([name]) => name);
}

function isShownAt({ classList }: HTMLElement, viewport: CharacterViewport): boolean {
  const isHiddenOnPhone = classList.contains("hidden");
  if (viewport === "phone") return !isHiddenOnPhone;
  return !classList.contains("sm:hidden") && (!isHiddenOnPhone || classList.contains("sm:block"));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function makeCharacters(count: number): NoteView["characters"] {
  return Array.from({ length: count }, (_, index) => ({
    avatar: null,
    characterId: `character-${index + 1}`,
    displayName: null,
    name: `Персонаж ${index + 1}`,
    portrait: null,
  }));
}

function noteCall(method: string) {
  return fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes("/api/notes/note-1") &&
      String(init?.method ?? "GET").toUpperCase() === method,
  ) as [string, RequestInit] | undefined;
}

function patchBody(): unknown {
  const call = noteCall("PATCH");
  if (call === undefined) throw new Error("no PATCH call was made");
  return JSON.parse(String(call[1].body));
}

function renderCard(note: NoteView, layout: NoteCardLayout = "list") {
  return renderWithProviders(<NoteArchiveCard layout={layout} note={note} />);
}

function stayOnPageAfterNextClick() {
  document.addEventListener("click", (event) => event.preventDefault(), { once: true });
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/notes/note-1") && method === "PATCH") {
      const body = JSON.parse(String(init?.body)) as Partial<NoteView>;
      return Promise.resolve(jsonResponse(makeBookNote(body)));
    }
    if (url.includes("/api/notes/note-1") && method === "DELETE") {
      return Promise.resolve(jsonResponse(NOTE_DELETION_RECEIPT));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  restoreMetrics();
  restoreMetrics = () => undefined;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("NoteArchiveCard book header", () => {
  it("links the book title to the book page", () => {
    renderCard(makeBookNote());

    expect(screen.getByRole("link", { name: "Дюна" })).toHaveAttribute("href", "/books/book-1");
  });

  it("shows the book author under the title", () => {
    renderCard(makeBookNote());

    expect(screen.getByText("Френк Герберт")).toBeInTheDocument();
  });

  it("falls back to the unknown-author label when the book has no author", () => {
    renderCard(makeBookNote({ book: { author: null, cover: null, id: "book-1", title: "Дюна" } }));

    expect(screen.getByText("Автор невідомий")).toBeInTheDocument();
  });
});

describe("NoteArchiveCard series header", () => {
  it("links the series name to the series page", () => {
    renderCard(makeSeriesNote());

    expect(screen.getByRole("link", { name: "Хроніки Дюни" })).toHaveAttribute(
      "href",
      "/series/series-1",
    );
  });

  it("shows the series authors and its book count", () => {
    renderCard(makeSeriesNote());

    expect(screen.getByText("Френк Герберт")).toBeInTheDocument();
    expect(screen.getByText("6 книг")).toBeInTheDocument();
  });
});

describe("NoteArchiveCard embedded layout", () => {
  it("drops the entity header on a Details page", () => {
    renderCard(makeBookNote(), "embedded");

    expect(screen.queryByRole("link", { name: "Дюна" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("keeps the favorite, pin and actions controls on a Details page", () => {
    renderCard(makeBookNote(), "embedded");

    expect(
      within(screen.getByRole("article"))
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Закріплена нотатка", "Улюблена нотатка", "Дії з нотаткою", "Відкрити нотатку"]);
  });
});

describe("NoteArchiveCard structure", () => {
  it("reads the entity header, the category, the actions, the title and then the text", () => {
    renderCard(makeBookNote({ category: "plot", title: "Видіння Пола" }));

    expect(
      inDocumentOrder({
        actions: screen.getByRole("button", { name: "Закріплена нотатка" }),
        category: screen.getByText("Сюжет"),
        entityHeader: screen.getByRole("heading", { level: 3, name: "Дюна" }),
        text: screen.getByText(NOTE_FIXTURE.text),
        title: screen.getByRole("heading", { level: 4, name: "Видіння Пола" }),
      }),
    ).toEqual(["entityHeader", "category", "actions", "title", "text"]);
  });

  it.each(["embedded", "list"] as const)(
    "keeps the pin, the favorite and the menu in one group in the %s layout",
    (layout) => {
      renderCard(makeBookNote(), layout);

      const group = screen.getByRole("button", { name: "Закріплена нотатка" }).parentElement;

      expect(screen.getByRole("button", { name: "Улюблена нотатка" }).parentElement).toBe(group);
      expect(screen.getByRole("button", { name: "Дії з нотаткою" }).parentElement).toBe(group);
    },
  );

  it("nests no button or link inside another button or link", () => {
    renderCard(
      makeBookNote({ category: "plot", characters: makeCharacters(7), title: "Видіння Пола" }),
    );

    const card = within(screen.getByRole("article"));
    const buttons = card.getAllByRole("button", { hidden: true });
    const links = card.getAllByRole("link", { hidden: true });
    const controls = [...buttons, ...links];
    const holdsAnotherControl = (outer: HTMLElement) =>
      controls.some((control) => control !== outer && outer.contains(control));

    expect(controls.filter(holdsAnotherControl)).toHaveLength(0);
  });
});

describe("NoteArchiveCard category", () => {
  it("shows the translated category", () => {
    renderCard(makeBookNote({ category: "plot" }));

    expect(screen.getByText("Сюжет")).toBeInTheDocument();
  });

  it("shows the custom category name for a note filed under other", () => {
    renderCard(makeBookNote({ category: "other", customCategory: "  Пророцтва  " }));

    expect(screen.getByText("Пророцтва")).toBeInTheDocument();
    expect(screen.queryByText("Інше")).not.toBeInTheDocument();
  });

  it("renders no category chip for an uncategorised note", () => {
    renderCard(makeBookNote({ category: null }));

    expect(screen.queryByText("Персонажі")).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard book location", () => {
  it("shows the chapter and the page on the card", () => {
    renderCard(makeBookNote({ chapter: "Розділ III", page: 87 }));

    expect(screen.getByText("Розділ III")).toBeInTheDocument();
    expect(screen.getByText("стор. 87")).toBeInTheDocument();
  });

  it("shows only the page when the note has no chapter", () => {
    renderCard(makeBookNote({ chapter: "   ", page: 87 }));

    expect(screen.getByText("стор. 87")).toBeInTheDocument();
    expect(screen.queryByText("·")).not.toBeInTheDocument();
  });

  it("uses the short page label on the card, not the Full View one", () => {
    renderCard(makeBookNote({ chapter: "Розділ III", page: 87 }));

    expect(screen.queryByText("Сторінка")).not.toBeInTheDocument();
    expect(screen.queryByText("Розділ")).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard series location", () => {
  it("never shows chapter or page on a series card, even with legacy values", () => {
    renderCard(makeSeriesNote({ chapter: "Том 2", page: 12 }));

    expect(screen.queryByText("Том 2")).not.toBeInTheDocument();
    expect(screen.queryByText(/стор\./)).not.toBeInTheDocument();
    expect(screen.queryByText("Збережене місце")).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard spoilers", () => {
  it("keeps the spoiler text out of the DOM behind the gate", () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    expect(screen.queryByText(NOTE_FIXTURE.text)).not.toBeInTheDocument();
    expect(screen.getByText(spoilerCopy.hidden)).toBeInTheDocument();
  });

  it.each([
    { entity: "book", note: makeBookNote({ isSpoiler: true }) },
    { entity: "series", note: makeSeriesNote({ isSpoiler: true }) },
  ])("explains the whole gate of a $entity note with the shared description", ({ note }) => {
    renderCard(note);

    expect(screen.getByText(spoilerCopy.wholeDescription)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.showNote })).toBeInTheDocument();
  });

  it("drops the repeated description from the compact gate", () => {
    renderCard(makeBookNote({ isSpoiler: true }), "compact");

    expect(screen.getByText(spoilerCopy.hidden)).toBeInTheDocument();
    expect(screen.queryByText(spoilerCopy.wholeDescription)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.showNote })).toBeInTheDocument();
  });

  it("shows the generic category and the page but keeps the custom category and the chapter off a masked card", () => {
    renderCard(
      makeBookNote({
        category: "other",
        chapter: "Розділ III",
        customCategory: "Смерть Лето",
        isSpoiler: true,
        page: 87,
      }),
    );

    expect(screen.getByText(messages.notes.categories.other)).toBeInTheDocument();
    expect(screen.getByText("стор. 87")).toBeInTheDocument();
    expect(screen.queryByText("Смерть Лето")).not.toBeInTheDocument();
    expect(screen.queryByText("Розділ III")).not.toBeInTheDocument();
  });

  it("masks the note again once the Full View closes", async () => {
    renderCard(makeBookNote({ isSpoiler: true, title: "Видіння Пола" }));

    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showNote }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.queryByText(NOTE_FIXTURE.text)).not.toBeInTheDocument();
    expect(screen.queryByText("Видіння Пола")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: spoilerCopy.showNote })).toBeInTheDocument();
  });

  it("does not reveal the text inline when the gate is opened", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    await userEvent.click(screen.getByRole("button", { name: "Показати нотатку" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(NOTE_FIXTURE.text)).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { hidden: true })).queryByText(NOTE_FIXTURE.text),
    ).not.toBeInTheDocument();
  });

  it("leaves the gate as the only way to open a spoiler note", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    expect(screen.queryByRole("button", { name: "Відкрити нотатку" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("article"));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard title", () => {
  const NOTE_TITLE = "Видіння Пола";

  it.each(["grid", "list"] as const)(
    "shows the title as a heading under the entity header, above the text, in the %s layout",
    (layout) => {
      renderCard(makeBookNote({ title: NOTE_TITLE }), layout);

      const entityHeading = screen.getByRole("heading", { level: 3, name: "Дюна" });
      const title = screen.getByRole("heading", { level: 4, name: NOTE_TITLE });
      const text = screen.getByText(NOTE_FIXTURE.text);

      expect(
        entityHeading.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
      expect(title.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    },
  );

  it("shows the title as the card's own heading, above the text, in the embedded layout", () => {
    renderCard(makeBookNote({ title: NOTE_TITLE }), "embedded");

    const title = screen.getByRole("heading", { level: 3, name: NOTE_TITLE });

    expect(
      title.compareDocumentPosition(screen.getByText(NOTE_FIXTURE.text)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("adds no heading beyond the entity header for an untitled note", () => {
    renderCard(makeBookNote({ title: null }));

    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Дюна"]);
  });

  it("keeps a spoiler note's title off the card, behind the gate", () => {
    renderCard(makeBookNote({ isSpoiler: true, title: NOTE_TITLE }));

    expect(screen.queryByText(NOTE_TITLE)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Показати нотатку" })).toBeInTheDocument();
  });

  it("shows a spoiler note's title in the Full View once the gate is opened", async () => {
    renderCard(makeBookNote({ isSpoiler: true, title: NOTE_TITLE }));

    await userEvent.click(screen.getByRole("button", { name: "Показати нотатку" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: NOTE_TITLE })).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { hidden: true })).queryByText(NOTE_TITLE),
    ).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard preview", () => {
  it("shows the whole text without the show-full button while it fits the clamp", () => {
    renderCard(makeBookNote());

    expect(screen.getByText(NOTE_FIXTURE.text)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Показати повністю" })).not.toBeInTheDocument();
  });

  it("offers the Full View once the text outgrows the clamp", () => {
    clampEverything();

    renderCard(makeBookNote());

    expect(screen.getByRole("button", { name: "Показати повністю" })).toBeInTheDocument();
  });

  it("opens the Full View instead of expanding the card", async () => {
    clampEverything();
    renderCard(makeBookNote());

    await userEvent.click(screen.getByRole("button", { name: "Показати повністю" }));

    expect(await screen.findByRole("dialog", { name: "Дюна" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { hidden: true })).getByRole("button", {
        hidden: true,
        name: "Показати повністю",
      }),
    ).toBeInTheDocument();
  });
});

describe.each([
  { kind: "titled", title: "Видіння Пола", trigger: "Видіння Пола" },
  { kind: "untitled", title: null, trigger: "Відкрити нотатку" },
])("NoteArchiveCard opening a $kind note", ({ title, trigger }) => {
  it("opens the Full View on a click even when the text fits the card", async () => {
    renderCard(makeBookNote({ title }));

    await userEvent.click(screen.getByRole("button", { name: trigger }));

    expect(await screen.findByRole("dialog", { name: "Дюна" })).toBeInTheDocument();
  });

  it.each([
    { key: "Enter", press: "{Enter}" },
    { key: "Space", press: " " },
  ])("opens the Full View with $key", async ({ press }) => {
    renderCard(makeBookNote({ title }));
    screen.getByRole("button", { name: trigger }).focus();

    await userEvent.keyboard(press);

    expect(await screen.findByRole("dialog", { name: "Дюна" })).toBeInTheDocument();
  });

  it("returns focus to the trigger on Escape", async () => {
    renderCard(makeBookNote({ title }));
    const openTrigger = screen.getByRole("button", { name: trigger });

    await userEvent.click(openTrigger);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(openTrigger).toHaveFocus();
  });
});

describe("NoteArchiveCard controls beside the open trigger", () => {
  it.each([
    { control: "pin", name: "Закріплена нотатка", role: "button" },
    { control: "actions menu", name: "Дії з нотаткою", role: "button" },
    { control: "book link", name: "Дюна", role: "link" },
    { control: "character link", name: "Персонаж 1", role: "link" },
  ])("does not open the Full View from the $control", async ({ name, role }) => {
    stayOnPageAfterNextClick();
    renderCard(makeBookNote({ characters: makeCharacters(2), title: "Видіння Пола" }));

    await userEvent.click(screen.getByRole(role, { name }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("NoteArchiveCard Full View focus", () => {
  it("returns focus to the spoiler gate button on close", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));
    const trigger = screen.getByRole("button", { name: "Показати нотатку" });

    await userEvent.click(trigger);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("returns focus to the show-full button on close", async () => {
    clampEverything();
    renderCard(makeBookNote());
    const trigger = screen.getByRole("button", { name: "Показати повністю" });

    await userEvent.click(trigger);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("moves focus to the note text when the Full View opens", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    await userEvent.click(screen.getByRole("button", { name: "Показати нотатку" }));

    const body = await screen.findByRole("region", { name: "Текст нотатки" });
    await waitFor(() => expect(body).toHaveFocus());
  });
});

describe("NoteArchiveCard favorite", () => {
  it("marks the heart as not pressed for an ordinary note", () => {
    renderCard(makeBookNote({ isFavorite: false }));

    expect(screen.getByRole("button", { name: "Улюблена нотатка" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("marks the heart as pressed for a favorite note", () => {
    renderCard(makeBookNote({ isFavorite: true }));

    expect(screen.getByRole("button", { name: "Улюблена нотатка" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("asks the API to mark the note favorite", async () => {
    renderCard(makeBookNote({ isFavorite: false }));

    await userEvent.click(screen.getByRole("button", { name: "Улюблена нотатка" }));

    await waitFor(() => expect(noteCall("PATCH")).toBeDefined());
    expect(patchBody()).toEqual({ isFavorite: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Нотатку додано в улюблені."));
  });

  it("asks the API to drop a favorite note from favorites", async () => {
    renderCard(makeBookNote({ isFavorite: true }));

    await userEvent.click(screen.getByRole("button", { name: "Улюблена нотатка" }));

    await waitFor(() => expect(noteCall("PATCH")).toBeDefined());
    expect(patchBody()).toEqual({ isFavorite: false });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Нотатку прибрано з улюблених."),
    );
  });

  it("reports a failed favorite update", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    renderCard(makeBookNote());

    await userEvent.click(screen.getByRole("button", { name: "Улюблена нотатка" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Не вдалося оновити нотатку. Спробуйте ще раз."),
    );
  });
});

describe("NoteArchiveCard pin", () => {
  it("marks the pin as not pressed for an unpinned note", () => {
    renderCard(makeBookNote({ isPinned: false }));

    expect(screen.getByRole("button", { name: "Закріплена нотатка" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("marks the pin as pressed for a pinned note", () => {
    renderCard(makeBookNote({ isPinned: true }));

    expect(screen.getByRole("button", { name: "Закріплена нотатка" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("asks the API to pin the note", async () => {
    renderCard(makeBookNote({ isPinned: false }));

    await userEvent.click(screen.getByRole("button", { name: "Закріплена нотатка" }));

    await waitFor(() => expect(noteCall("PATCH")).toBeDefined());
    expect(patchBody()).toEqual({ isPinned: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Нотатку закріплено."));
  });

  it("asks the API to unpin a pinned note", async () => {
    renderCard(makeBookNote({ isPinned: true }));

    await userEvent.click(screen.getByRole("button", { name: "Закріплена нотатка" }));

    await waitFor(() => expect(noteCall("PATCH")).toBeDefined());
    expect(patchBody()).toEqual({ isPinned: false });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Нотатку відкріплено."));
  });
});

describe("NoteArchiveCard actions menu", () => {
  const noteActions = messages.notes.actions;
  const deleteDialog = messages.notes.deleteDialog;

  async function openDeleteConfirmation() {
    const actions = screen.getByRole("button", { name: messages.notes.card.menu });
    await userEvent.click(actions);
    await userEvent.click(await screen.findByRole("menuitem", { name: noteActions.delete }));
    return { actions, confirmation: await screen.findByRole("alertdialog") };
  }

  function holdDelete() {
    let release: () => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(jsonResponse(NOTE_DELETION_RECEIPT));
        }),
    );
    return () => release();
  }

  it("offers exactly editing and deletion", async () => {
    renderCard(makeBookNote());

    await userEvent.click(screen.getByRole("button", { name: "Дії з нотаткою" }));

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Редагувати",
      "Видалити нотатку",
    ]);
  });

  it("asks for confirmation before deleting", async () => {
    renderCard(makeBookNote());

    await openDeleteConfirmation();

    expect(await screen.findByRole("alertdialog")).toHaveAccessibleName("Видалити нотатку?");
    expect(noteCall("DELETE")).toBeUndefined();
  });

  it("says the note moves to the trash, where it can be restored", async () => {
    renderCard(makeBookNote());

    const { confirmation } = await openDeleteConfirmation();

    expect(confirmation).toHaveAccessibleDescription(deleteDialog.description);
    expect(confirmation).not.toHaveTextContent(/неможливо скасувати/i);
  });

  it("deletes the note once the confirmation is accepted and confirms it with a title only", async () => {
    renderCard(makeBookNote());

    const { confirmation } = await openDeleteConfirmation();
    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() => expect(noteCall("DELETE")).toBeDefined());
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Нотатку видалено.",
        expect.objectContaining({ description: undefined }),
      ),
    );
  });

  it("keeps the confirmation open with an inline error when the server rejects the delete", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "nope" }, 404)));
    renderCard(makeBookNote());
    const { confirmation } = await openDeleteConfirmation();

    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
      messages.notes.toast.deleteError,
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("closes and admits an unknown outcome when the delete fails on the server", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    renderCard(makeBookNote());
    const { confirmation } = await openDeleteConfirmation();

    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.warning).toHaveBeenCalledWith(
      messages.common.outcome.unknownTitle,
      expect.anything(),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sends a single DELETE when the confirmation is pressed twice", async () => {
    const release = holdDelete();
    renderCard(makeBookNote());
    const { confirmation } = await openDeleteConfirmation();

    await userEvent
      .setup({ delay: null })
      .dblClick(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    release();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.notes.toast.deleted, expect.anything()),
    );
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(1);
  });

  it.each([
    {
      cancel: (confirmation: HTMLElement) =>
        userEvent.click(
          within(confirmation).getByRole("button", { name: messages.common.confirmation.cancel }),
        ),
      how: "Скасувати",
    },
    { cancel: () => userEvent.keyboard("{Escape}"), how: "Escape" },
  ])("returns focus to the actions menu when $how cancels the deletion", async ({ cancel }) => {
    renderCard(makeBookNote());
    const { actions, confirmation } = await openDeleteConfirmation();

    await cancel(confirmation);

    await waitFor(() => expect(actions).toHaveFocus());
    expect(noteCall("DELETE")).toBeUndefined();
  });

  it("hands focus to the character context once the only note is deleted there", async () => {
    const onLeave = vi.fn();
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-0", onLeave, showsBook: false }}
        layout="list"
        note={makeBookNote()}
      />,
    );
    const { actions, confirmation } = await openDeleteConfirmation();

    await userEvent.click(within(confirmation).getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(actions).not.toHaveFocus();
  });

  it("asks before the editor of a masked note opens", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    await userEvent.click(screen.getByRole("button", { name: messages.notes.card.menu }));
    const edit = await screen.findByRole("menuitem", { name: noteActions.edit });
    expect(edit).not.toHaveAttribute("aria-disabled");
    await userEvent.click(edit);

    expect(
      await screen.findByRole("alertdialog", { name: spoilerCopy.editBoundary.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: messages.notes.form.editTitle }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE_FIXTURE.text)).not.toBeInTheDocument();
  });

  it("still asks for the boundary after the hidden text was opened and closed", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));
    await userEvent.click(screen.getByRole("button", { name: spoilerCopy.showNote }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: messages.notes.card.menu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: noteActions.edit }));

    expect(
      await screen.findByRole("alertdialog", { name: spoilerCopy.editBoundary.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: messages.notes.form.editTitle }),
    ).not.toBeInTheDocument();
  });

  it("returns focus to the actions menu and opens no editor when the boundary is cancelled", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));
    const actions = screen.getByRole("button", { name: messages.notes.card.menu });

    await userEvent.click(actions);
    await userEvent.click(await screen.findByRole("menuitem", { name: noteActions.edit }));
    const boundary = await screen.findByRole("alertdialog", {
      name: spoilerCopy.editBoundary.title,
    });
    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(actions).toHaveFocus());
    expect(
      screen.queryByRole("dialog", { name: messages.notes.form.editTitle }),
    ).not.toBeInTheDocument();
    expect(noteCall("PATCH")).toBeUndefined();
  });

  it("opens the edit form once the boundary is confirmed", async () => {
    renderCard(makeBookNote({ isSpoiler: true }));

    await userEvent.click(screen.getByRole("button", { name: messages.notes.card.menu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: noteActions.edit }));
    await userEvent.click(
      await screen.findByRole("button", { name: spoilerCopy.editBoundary.confirm }),
    );

    expect(
      await screen.findByRole("dialog", { name: messages.notes.form.editTitle }),
    ).toBeInTheDocument();
  });

  it("opens the edit form of an ordinary note without the boundary", async () => {
    renderCard(makeBookNote());

    await userEvent.click(screen.getByRole("button", { name: messages.notes.card.menu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: noteActions.edit }));

    expect(
      await screen.findByRole("dialog", { name: messages.notes.form.editTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("leaves no separator between unlinking and deleting in a character profile", async () => {
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-1", onLeave: vi.fn(), showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: makeCharacters(2) })}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: messages.notes.card.menu }));
    const menu = await screen.findByRole("menu");

    expect(within(menu).getAllByRole("separator")).toHaveLength(1);
    expect(
      inDocumentOrder({
        delete: within(menu).getByRole("menuitem", { name: noteActions.delete }),
        edit: within(menu).getByRole("menuitem", { name: noteActions.edit }),
        separator: within(menu).getByRole("separator"),
        unlink: within(menu).getByRole("menuitem", { name: noteActions.unlinkCharacter }),
      }),
    ).toEqual(["edit", "separator", "unlink", "delete"]);
  });
});

describe("NoteArchiveCard pending toggles", () => {
  function holdPatch() {
    let release: () => void = () => undefined;
    fetchMock.mockImplementation(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          release = () =>
            resolve(
              jsonResponse(makeBookNote(JSON.parse(String(init?.body)) as Partial<NoteView>)),
            );
        }),
    );
    return () => release();
  }

  it("keeps keyboard focus on the favorite toggle while the update is saving", async () => {
    const release = holdPatch();
    renderCard(makeBookNote({ isFavorite: false }));
    const favorite = screen.getByRole("button", { name: "Улюблена нотатка" });
    favorite.focus();

    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(favorite).toHaveAttribute("aria-disabled", "true"));
    expect(favorite).toHaveFocus();
    release();
    await waitFor(() => expect(favorite).toHaveAttribute("aria-disabled", "false"));
  });

  it("sends a single PATCH when the pin is pressed twice while saving", async () => {
    const release = holdPatch();
    renderCard(makeBookNote({ isPinned: false }));
    const pin = screen.getByRole("button", { name: "Закріплена нотатка" });
    pin.focus();

    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");

    expect(pin).toHaveFocus();
    release();
    await waitFor(() => expect(pin).toHaveAttribute("aria-disabled", "false"));
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
  });
});

describe("NoteArchiveCard linked characters", () => {
  const CHARACTERS = ["Пол", "Чані", "Стілгар", "Джессіка"].map((name, index) => ({
    avatar: null,
    characterId: `character-${index}`,
    displayName: null,
    name,
    portrait: null,
  }));

  const unlinkDialog = messages.notes.unlinkDialog;

  async function openUnlinkConfirmation(onLeave: () => void) {
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-0", onLeave, showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: CHARACTERS.slice(0, 2) })}
      />,
    );
    const actions = screen.getByRole("button", { name: "Дії з нотаткою" });
    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.notes.actions.unlinkCharacter }),
    );
    return { actions, confirmation: await screen.findByRole("alertdialog") };
  }

  function holdUnlinkPatch() {
    let release: () => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          release = () =>
            resolve(jsonResponse(makeBookNote({ characters: CHARACTERS.slice(1, 2) })));
        }),
    );
    return () => release();
  }

  function failUnlinkPatch() {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
  }

  function rejectUnlinkPatch() {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "conflict" }, 409)));
  }

  it("links each character to its profile in the note book and folds the rest into +N", async () => {
    renderCard(makeBookNote({ characters: CHARACTERS }));

    expect(
      characterList()
        .getAllByRole("link")
        .map((link) => [link.getAttribute("aria-label"), link.getAttribute("href")]),
    ).toEqual([
      ["Пол", "/characters/character-0?tab=notes&noteBook=book-1"],
      ["Чані", "/characters/character-1?tab=notes&noteBook=book-1"],
      ["Стілгар", "/characters/character-2?tab=notes&noteBook=book-1"],
      ["Джессіка", "/characters/character-3?tab=notes&noteBook=book-1"],
    ]);

    await userEvent.click(screen.getByRole("button", { name: "Показати всіх персонажів, ще 1" }));

    expect(await screen.findByRole("dialog")).toHaveTextContent("Джессіка");
  });

  it("keeps character names of a spoiler note out of the card", () => {
    renderCard(makeBookNote({ characters: CHARACTERS, isSpoiler: true }));

    expect(screen.queryByRole("link", { name: "Пол" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Повʼязані персонажі" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Показати всіх персонажів/ }),
    ).not.toBeInTheDocument();
  });

  it("does not repeat the profile character inside its own profile", () => {
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-0", onLeave: vi.fn(), showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: CHARACTERS.slice(0, 2) })}
      />,
    );

    expect(screen.queryByRole("link", { name: "Пол" })).not.toBeInTheDocument();
    const otherCharacter = screen.getByRole("link", { name: "Чані" });
    expect(within(otherCharacter).getByText("Чані")).toBeInTheDocument();
  });

  it("unlinks only the profile character after confirmation", async () => {
    const onLeave = vi.fn();
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-0", onLeave, showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: CHARACTERS.slice(0, 2) })}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Дії з нотаткою" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.notes.actions.unlinkCharacter }),
    );
    const confirmation = await screen.findByRole("alertdialog");
    expect(noteCall("PATCH")).toBeUndefined();
    await userEvent.click(
      within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction }),
    );

    await waitFor(() => expect(onLeave).toHaveBeenCalled());
    expect(patchBody()).toEqual({ characterIds: ["character-1"] });
  });

  it.each([
    {
      cancel: (confirmation: HTMLElement) =>
        userEvent.click(within(confirmation).getByRole("button", { name: "Скасувати" })),
      how: "Скасувати",
    },
    { cancel: () => userEvent.keyboard("{Escape}"), how: "Escape" },
  ])("returns focus to the actions menu when $how cancels the unlink", async ({ cancel }) => {
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-0", onLeave: vi.fn(), showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: CHARACTERS.slice(0, 2) })}
      />,
    );
    const actions = screen.getByRole("button", { name: "Дії з нотаткою" });

    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: messages.notes.actions.unlinkCharacter }),
    );
    await cancel(await screen.findByRole("alertdialog"));

    await waitFor(() => expect(actions).toHaveFocus());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(noteCall("PATCH")).toBeUndefined();
  });

  it("hands focus to the character context instead of the actions menu once the unlink is saved", async () => {
    const onLeave = vi.fn();
    const { actions, confirmation } = await openUnlinkConfirmation(onLeave);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction }),
    );

    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(actions).not.toHaveFocus();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the confirmation open with an inline error when the server rejects the unlink", async () => {
    rejectUnlinkPatch();
    const onLeave = vi.fn();
    const { confirmation } = await openUnlinkConfirmation(onLeave);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction }),
    );

    expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
      messages.notes.toast.unlinkError,
    );
    expect(confirmation).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("closes the confirmation and admits an unknown outcome when the server fails", async () => {
    failUnlinkPatch();
    const onLeave = vi.fn();
    const { actions, confirmation } = await openUnlinkConfirmation(onLeave);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.warning).toHaveBeenCalledWith(
      messages.common.outcome.unknownTitle,
      expect.anything(),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(actions).toHaveFocus());
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("returns focus to the actions menu when a rejected unlink is cancelled", async () => {
    rejectUnlinkPatch();
    const onLeave = vi.fn();
    const { actions, confirmation } = await openUnlinkConfirmation(onLeave);
    await userEvent.click(
      within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction }),
    );
    await within(confirmation).findByRole("alert");
    const cancelButton = within(confirmation).getByRole("button", {
      name: messages.common.confirmation.cancel,
    });
    await waitFor(() => expect(cancelButton).toBeEnabled());

    await userEvent.click(cancelButton);

    await waitFor(() => expect(actions).toHaveFocus());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("parks focus on the unlink confirmation while the request is pending", async () => {
    const release = holdUnlinkPatch();
    const { confirmation } = await openUnlinkConfirmation(vi.fn());
    const confirm = within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction });

    await userEvent.click(confirm);

    await waitFor(() => expect(confirm).toHaveTextContent(unlinkDialog.unlinking));
    expect(confirm).toBeDisabled();
    await waitFor(() => expect(confirmation).toHaveFocus());
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("sends a single PATCH when the unlink is confirmed again while pending", async () => {
    const release = holdUnlinkPatch();
    const { confirmation } = await openUnlinkConfirmation(vi.fn());
    const confirm = within(confirmation).getByRole("button", { name: unlinkDialog.confirmAction });

    await userEvent.click(confirm);
    await waitFor(() => expect(confirm).toBeDisabled());
    await userEvent.click(confirm);

    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
    expect(confirmation).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
});

describe("NoteArchiveCard character summary", () => {
  it("shows no character list for a note without characters", () => {
    renderCard(makeBookNote({ characters: [] }));

    expect(screen.queryByRole("list", { name: "Повʼязані персонажі" })).not.toBeInTheDocument();
  });

  it("names a single character in visible text", () => {
    renderCard(makeBookNote({ characters: makeCharacters(1) }));

    const links = characterList().getAllByRole("link");

    expect(links).toHaveLength(1);
    expect(characterList().getByRole("link", { name: "Персонаж 1" })).toBeInTheDocument();
    expect(characterList().getByText("Персонаж 1")).toBeInTheDocument();
  });

  it("tells characters with the same initial apart by accessible name only", () => {
    renderCard(makeBookNote({ characters: makeCharacters(2) }));

    expect(characterList().getAllByText("П")).toHaveLength(2);
    expect(characterList().getByRole("link", { name: "Персонаж 1" })).toBeInTheDocument();
    expect(characterList().getByRole("link", { name: "Персонаж 2" })).toBeInTheDocument();
    expect(characterList().queryByText(/Персонаж/)).not.toBeInTheDocument();
  });

  it.each([
    { phone: { avatars: 2, counters: [] }, total: 2, wide: { avatars: 2, counters: [] } },
    { phone: { avatars: 3, counters: [] }, total: 3, wide: { avatars: 3, counters: [] } },
    { phone: { avatars: 3, counters: ["+1"] }, total: 4, wide: { avatars: 4, counters: [] } },
    { phone: { avatars: 3, counters: ["+2"] }, total: 5, wide: { avatars: 5, counters: [] } },
    { phone: { avatars: 3, counters: ["+3"] }, total: 6, wide: { avatars: 6, counters: [] } },
    { phone: { avatars: 3, counters: ["+4"] }, total: 7, wide: { avatars: 6, counters: ["+1"] } },
    {
      phone: { avatars: 3, counters: ["+17"] },
      total: 20,
      wide: { avatars: 6, counters: ["+14"] },
    },
  ])("accounts for all $total characters at both widths of the list", ({ phone, total, wide }) => {
    renderCard(makeBookNote({ characters: makeCharacters(total) }));

    expect(charactersShownAt("phone")).toEqual(phone);
    expect(charactersShownAt("wide")).toEqual(wide);
  });

  it.each([
    { layout: "embedded", wide: { avatars: 6, counters: ["+14"] } },
    { layout: "grid", wide: { avatars: 4, counters: ["+16"] } },
  ] as const)("accounts for 20 characters at both widths of the $layout", ({ layout, wide }) => {
    renderCard(makeBookNote({ characters: makeCharacters(20) }), layout);

    expect(charactersShownAt("phone")).toEqual({ avatars: 3, counters: ["+17"] });
    expect(charactersShownAt("wide")).toEqual(wide);
  });

  it("keeps the same single counter at every width of the compact layout", () => {
    renderCard(makeBookNote({ characters: makeCharacters(20) }), "compact");

    expect(characterList().getAllByRole("button")).toHaveLength(1);
    expect(charactersShownAt("phone")).toEqual({ avatars: 3, counters: ["+17"] });
    expect(charactersShownAt("wide")).toEqual({ avatars: 3, counters: ["+17"] });
  });

  it("counts only the other characters inside a character profile", () => {
    renderWithProviders(
      <NoteArchiveCard
        characterContext={{ characterId: "character-1", onLeave: vi.fn(), showsBook: false }}
        layout="list"
        note={makeBookNote({ characters: makeCharacters(7) })}
      />,
    );

    expect(charactersShownAt("phone")).toEqual({ avatars: 3, counters: ["+3"] });
    expect(charactersShownAt("wide")).toEqual({ avatars: 6, counters: [] });
  });

  it("opens the Full View with every character named from the +N button", async () => {
    renderCard(makeBookNote({ characters: makeCharacters(20) }));

    await userEvent.click(screen.getByRole("button", { name: "Показати всіх персонажів, ще 14" }));

    const dialog = within(await screen.findByRole("dialog"));
    const list = dialog.getByRole("list", { name: "Повʼязані персонажі" });
    const links = within(list).getAllByRole("link");
    expect(links.map((link) => within(link).getByText(/^Персонаж \d+$/).textContent)).toEqual(
      makeCharacters(20).map(({ name }) => name),
    );
  });

  it("returns focus to the +N button when the Full View closes", async () => {
    renderCard(makeBookNote({ characters: makeCharacters(20) }));
    const showAll = screen.getByRole("button", { name: "Показати всіх персонажів, ще 14" });

    await userEvent.click(showAll);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(showAll).toHaveFocus();
  });

  it("names a character in a tooltip when its avatar is hovered", async () => {
    renderCard(makeBookNote({ characters: makeCharacters(2) }));

    await userEvent.hover(screen.getByRole("link", { name: "Персонаж 2" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(/^Персонаж 2$/);
  });

  it("says how many characters are hidden when the +N button is hovered", async () => {
    renderCard(makeBookNote({ characters: makeCharacters(7) }));

    await userEvent.hover(screen.getByRole("button", { name: "Показати всіх персонажів, ще 1" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(/^Ще 1 персонаж$/);
  });
});
