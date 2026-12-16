import { renderHook } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import type { NotesAdvancedValues } from "../model/notes-archive-query";

import { NOTES_ARCHIVE } from "../model/notes-archive-query";
import { useNotesFilterDraft } from "./use-notes-filter-draft";

type DraftProps = { scopeKey: string };

const COMMITTED_VALUES: NotesAdvancedValues = {
  ...NOTES_ARCHIVE.emptyDimensions,
  book: ["5d3f9a1c-2b7e-4c8d-9f0a-1e2d3c4b5a69"],
  hasPage: true,
};

function setupNotesDraft() {
  const onApply = vi.fn<(values: NotesAdvancedValues) => void>();
  const initialProps: DraftProps = { scopeKey: "books" };
  const { rerender, result } = renderHook(
    (props: DraftProps) =>
      useNotesFilterDraft({
        onApply,
        scopeKey: props.scopeKey,
        values: COMMITTED_VALUES,
      }),
    { initialProps },
  );
  return { onApply, rerender, result };
}

describe("useNotesFilterDraft", () => {
  it("resets only the draft and keeps the sheet open without applying anything", () => {
    const { onApply, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.resetDraft());

    expect(result.current.draft).toStrictEqual(NOTES_ARCHIVE.emptyDimensions);
    expect(result.current.open).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  });

  it("applies nothing when the sheet closes without Apply after edits", () => {
    const { onApply, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ hasChapter: true }));
    act(() => result.current.changeOpen(false));

    expect(result.current.open).toBe(false);
    expect(onApply).not.toHaveBeenCalled();
  });

  it("applies the empty values once when Apply follows Reset", () => {
    const { onApply, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.resetDraft());
    act(() => result.current.applyDraft());

    expect(onApply).toHaveBeenCalledExactlyOnceWith(NOTES_ARCHIVE.emptyDimensions);
    expect(result.current.open).toBe(false);
  });

  it("applies the changed advanced values", () => {
    const { onApply, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ hasChapter: true }));
    act(() => result.current.applyDraft());

    expect(onApply).toHaveBeenCalledExactlyOnceWith({ ...COMMITTED_VALUES, hasChapter: true });
  });

  it("applies nothing when Apply follows opening without edits", () => {
    const { onApply, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
  });

  it("closes the sheet when the scope changes while it is open", () => {
    const { rerender, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    rerender({ scopeKey: "series" });

    expect(result.current.open).toBe(false);
  });

  it("applies nothing from a reset draft once the scope changed under it", () => {
    const { onApply, rerender, result } = setupNotesDraft();

    act(() => result.current.changeOpen(true));
    act(() => result.current.resetDraft());
    rerender({ scopeKey: "series" });
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
  });
});
