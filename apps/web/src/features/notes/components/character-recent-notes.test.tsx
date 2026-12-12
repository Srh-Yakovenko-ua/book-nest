import "@testing-library/jest-dom/vitest";

import type { NoteView, Paginator } from "@app/shared";
import type { ComponentProps } from "react";

import { useQuery } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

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
  it("names a spoiler note as a spoiler without its title or text", () => {
    renderWithProviders(
      <RecentNotesHarness notes={[makeBookNote({ ...SPOILER_NOTE, isSpoiler: true })]} />,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: messages.notes.characterHub.spoilerTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByText(SPOILER_NOTE.title)).not.toBeInTheDocument();
    expect(screen.queryByText(SPOILER_NOTE.text)).not.toBeInTheDocument();
  });
});
