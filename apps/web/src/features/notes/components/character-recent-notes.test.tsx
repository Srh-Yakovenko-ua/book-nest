import "@testing-library/jest-dom/vitest";

import type { NoteView, Paginator } from "@app/shared";
import type { ComponentProps } from "react";

import { useQuery } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { NoteCharacterContext } from "../model/note-characters";

import { makeBookNote } from "../model/notes.fixtures";
import { CharacterRecentNotes } from "./character-recent-notes";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const CONTEXT: NoteCharacterContext = {
  character: { avatarUrl: null, id: "character-1", name: "Пол Атрейдес" },
  scope: {
    book: { author: "Френк Герберт", cover: null, id: "book-1", title: "Дюна" },
    kind: "book",
  },
};

const LABELS = {
  addNote: messages.notes.archive.addNote,
  otherAction: "Other action",
} as const;

const SPOILER_NOTE = {
  text: "Юе відчиняє ворота Харконненам.",
  title: "Зрада Юе",
} as const;

function RecentNotesHarness({ notes }: { notes: NoteView[] }) {
  const page: Paginator<NoteView> = {
    items: notes,
    page: 1,
    pagesCount: 1,
    pageSize: 3,
    totalCount: notes.length,
  };
  const preview = useQuery({
    initialData: page,
    queryFn: () => page,
    queryKey: ["/api/notes", "character-recent-notes", notes.length],
    staleTime: Infinity,
  });
  return (
    <>
      <CharacterRecentNotes context={CONTEXT} onOpenAll={() => undefined} preview={preview} />
      <button type="button">{LABELS.otherAction}</button>
    </>
  );
}

describe("CharacterRecentNotes add button focus", () => {
  it("keeps focus on the add button when the first note replaces the empty state", async () => {
    const view = renderWithProviders(<RecentNotesHarness notes={[]} />);
    const emptyStateAdd = screen.getByRole("button", { name: LABELS.addNote });
    await userEvent.tab();
    expect(emptyStateAdd).toHaveFocus();

    view.rerender(<RecentNotesHarness notes={[makeBookNote()]} />);

    expect(emptyStateAdd).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: LABELS.addNote })).toHaveFocus();
  });

  it("leaves focus on another control when the first note replaces the empty state", async () => {
    const view = renderWithProviders(<RecentNotesHarness notes={[]} />);
    const emptyStateAdd = screen.getByRole("button", { name: LABELS.addNote });
    const otherAction = screen.getByRole("button", { name: LABELS.otherAction });
    await userEvent.click(otherAction);

    view.rerender(<RecentNotesHarness notes={[makeBookNote()]} />);

    expect(emptyStateAdd).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: LABELS.addNote })).not.toHaveFocus();
    expect(otherAction).toHaveFocus();
  });
});

describe("CharacterRecentNotes spoilers", () => {
  it("shows a spoiler row as a compact gate with only Show note, without its title, text or chapter", () => {
    renderWithProviders(
      <RecentNotesHarness
        notes={[makeBookNote({ ...SPOILER_NOTE, chapter: "Розділ IX", isSpoiler: true })]}
      />,
    );

    const row = within(screen.getByRole("listitem"));
    expect(row.getByText(messages.common.spoiler.hidden)).toBeInTheDocument();
    expect(row.getAllByRole("button").map((button) => button.textContent)).toEqual([
      messages.common.spoiler.showNote,
    ]);
    expect(row.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByText(SPOILER_NOTE.title)).not.toBeInTheDocument();
    expect(screen.queryByText(SPOILER_NOTE.text)).not.toBeInTheDocument();
    expect(screen.queryByText("Розділ IX")).not.toBeInTheDocument();
  });

  it("keeps the stretched title button for an ordinary row", () => {
    renderWithProviders(<RecentNotesHarness notes={[makeBookNote(SPOILER_NOTE)]} />);

    const row = within(screen.getByRole("listitem"));
    expect(row.getByRole("heading", { level: 3, name: SPOILER_NOTE.title })).toBeInTheDocument();
    expect(
      row.queryByRole("button", { name: messages.common.spoiler.showNote }),
    ).not.toBeInTheDocument();
  });
});
