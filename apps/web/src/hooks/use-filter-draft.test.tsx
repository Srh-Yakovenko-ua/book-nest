import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import { useFilterDraft } from "./use-filter-draft";

type DraftProps = { committed: RelationFilters; scopeKey?: string };

type DraftSetup = DraftProps & { validate?: (draft: RelationFilters) => boolean };

type RelationFilters = { depth: number; relations: string[] };

const DEFAULT_FILTERS: RelationFilters = { depth: 2, relations: ["parent"] };

function hasPositiveDepth(draft: RelationFilters): boolean {
  return draft.depth > 0;
}

function setupDraft({ committed, scopeKey, validate }: DraftSetup) {
  const onApply = vi.fn<(draft: RelationFilters) => void>();
  const initialProps: DraftProps = { committed, scopeKey };
  const { rerender, result } = renderHook(
    (props: DraftProps) =>
      useFilterDraft({
        committed: props.committed,
        defaults: DEFAULT_FILTERS,
        isEqual: areFilterValuesEqual,
        onApply,
        scopeKey: props.scopeKey,
        validate,
      }),
    { initialProps },
  );
  return { onApply, rerender, result };
}

describe("useFilterDraft", () => {
  it("opens with a snapshot of the committed filters it was last given", () => {
    const { rerender, result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    rerender({ committed: { depth: 4, relations: ["sibling"] } });
    act(() => result.current.changeOpen(true));

    expect(result.current.open).toBe(true);
    expect(result.current.draft).toStrictEqual({ depth: 4, relations: ["sibling"] });
  });

  it("edits only the draft without applying it or touching the committed filters", () => {
    const committed = { depth: 1, relations: ["parent"] };
    const { onApply, result } = setupDraft({ committed });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.setDraft((current) => ({ ...current, relations: ["sibling"] })));

    expect(result.current.draft).toStrictEqual({ depth: 3, relations: ["sibling"] });
    expect(onApply).not.toHaveBeenCalled();
    expect(committed).toStrictEqual({ depth: 1, relations: ["parent"] });
  });

  it("is clean right after opening", () => {
    const { result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));

    expect(result.current.isDirty).toBe(false);
  });

  it("turns dirty once the draft differs from the committed filters", () => {
    const { result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));

    expect(result.current.isDirty).toBe(true);
  });

  it("stays clean when the draft holds the committed relations in another order", () => {
    const { result } = setupDraft({ committed: { depth: 1, relations: ["parent", "sibling"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ relations: ["sibling", "parent"] }));

    expect(result.current.isDirty).toBe(false);
  });

  it("cannot reset a draft equal to the defaults", () => {
    const { result } = setupDraft({ committed: { depth: 2, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));

    expect(result.current.canReset).toBe(false);
  });

  it("can reset an unchanged draft whose committed filters differ from the defaults", () => {
    const { result } = setupDraft({ committed: { depth: 5, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));

    expect(result.current.isDirty).toBe(false);
    expect(result.current.canReset).toBe(true);
  });

  it("treats every draft as valid without a validate function", () => {
    const { result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: -1 }));

    expect(result.current.isValid).toBe(true);
    expect(result.current.canApply).toBe(true);
  });

  it("blocks apply while validate rejects the draft", () => {
    const { result } = setupDraft({
      committed: { depth: 1, relations: ["parent"] },
      validate: hasPositiveDepth,
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 0 }));

    expect(result.current.isValid).toBe(false);
    expect(result.current.canApply).toBe(false);
  });

  it("allows apply on a valid unchanged draft", () => {
    const { result } = setupDraft({
      committed: { depth: 1, relations: ["parent"] },
      validate: hasPositiveDepth,
    });

    act(() => result.current.changeOpen(true));

    expect(result.current.isDirty).toBe(false);
    expect(result.current.canApply).toBe(true);
  });

  it("resets the draft to non-empty defaults", () => {
    const { result } = setupDraft({ committed: { depth: 5, relations: ["child", "sibling"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 7 }));
    act(() => result.current.resetDraft());

    expect(result.current.draft).toStrictEqual({ depth: 2, relations: ["parent"] });
  });

  it("stays open and applies nothing on reset", () => {
    const { onApply, result } = setupDraft({
      committed: { depth: 5, relations: ["child", "sibling"] },
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.resetDraft());

    expect(result.current.open).toBe(true);
    expect(onApply).not.toHaveBeenCalled();
  });

  it("ignores apply while the draft is invalid", () => {
    const { onApply, result } = setupDraft({
      committed: { depth: 1, relations: ["parent"] },
      validate: hasPositiveDepth,
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 0 }));
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
    expect(result.current.open).toBe(true);
  });

  it("applies a dirty valid draft once and closes", () => {
    const { onApply, result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.applyDraft());

    expect(onApply).toHaveBeenCalledExactlyOnceWith({ depth: 3, relations: ["parent"] });
    expect(result.current.open).toBe(false);
  });

  it("closes an unchanged draft without applying it", () => {
    const { onApply, result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
    expect(result.current.open).toBe(false);
  });

  it("closes without applying a draft that holds the committed relations in another order", () => {
    const { onApply, result } = setupDraft({
      committed: { depth: 1, relations: ["parent", "sibling"] },
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ relations: ["sibling", "parent"] }));
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
    expect(result.current.open).toBe(false);
  });

  it("shows the committed filters again after a close discards the draft", () => {
    const { result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.changeOpen(false));

    expect(result.current.open).toBe(false);

    act(() => result.current.changeOpen(true));

    expect(result.current.draft).toStrictEqual({ depth: 1, relations: ["parent"] });
  });

  it("does not apply a draft discarded by a close", () => {
    const { onApply, result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.changeOpen(false));
    act(() => result.current.applyDraft());

    expect(onApply).not.toHaveBeenCalled();
  });

  it("keeps an open draft when committed arrives as a new object with reordered relations", () => {
    const { rerender, result } = setupDraft({
      committed: { depth: 1, relations: ["parent", "sibling"] },
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    rerender({ committed: { depth: 1, relations: ["sibling", "parent"] } });

    expect(result.current.open).toBe(true);
    expect(result.current.draft).toStrictEqual({ depth: 3, relations: ["parent", "sibling"] });
  });

  describe.each([
    {
      next: { committed: { depth: 4, relations: ["parent"] }, scopeKey: "book-1" },
      trigger: "committed filters change",
    },
    {
      next: { committed: { depth: 1, relations: ["parent"] }, scopeKey: "book-2" },
      trigger: "scope key changes",
    },
  ])("when the $trigger while the draft is open", ({ next }) => {
    function openStaleDraft() {
      const { onApply, rerender, result } = setupDraft({
        committed: { depth: 1, relations: ["parent"] },
        scopeKey: "book-1",
      });
      act(() => result.current.changeOpen(true));
      act(() => result.current.patchDraft({ depth: 3 }));
      rerender(next);
      return { onApply, result };
    }

    it("closes the stale draft", () => {
      const { result } = openStaleDraft();

      expect(result.current.open).toBe(false);
    });

    it("does not apply the stale draft", () => {
      const { onApply, result } = openStaleDraft();

      act(() => result.current.applyDraft());

      expect(onApply).not.toHaveBeenCalled();
    });

    it("opens the new committed filters next time", () => {
      const { result } = openStaleDraft();

      act(() => result.current.changeOpen(true));

      expect(result.current.draft).toStrictEqual(next.committed);
    });
  });

  it("commits its own apply once when the parent rerenders with the applied filters", () => {
    const { onApply, rerender, result } = setupDraft({
      committed: { depth: 1, relations: ["parent"] },
    });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.applyDraft());
    rerender({ committed: { depth: 3, relations: ["parent"] } });

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(result.current.open).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it("applies once when Apply fires twice before the parent rerenders", () => {
    const { onApply, result } = setupDraft({ committed: { depth: 1, relations: ["parent"] } });

    act(() => result.current.changeOpen(true));
    act(() => result.current.patchDraft({ depth: 3 }));
    act(() => result.current.applyDraft());
    act(() => result.current.applyDraft());

    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("leaves the committed object intact when the draft extends its relations", () => {
    const committed = { depth: 1, relations: ["parent"] };
    const { result } = setupDraft({ committed });

    act(() => result.current.changeOpen(true));
    act(() =>
      result.current.patchDraft({ relations: [...result.current.draft.relations, "sibling"] }),
    );

    expect(result.current.draft.relations).toStrictEqual(["parent", "sibling"]);
    expect(committed).toStrictEqual({ depth: 1, relations: ["parent"] });
  });
});
