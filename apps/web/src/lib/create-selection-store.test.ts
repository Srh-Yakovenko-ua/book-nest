import { describe, expect, it } from "vitest";

import { createSelectionStore, summarizeSelection } from "./create-selection-store";

function itemsOf(...ids: string[]) {
  return ids.map((id) => ({ id }));
}

function range(prefix: string, length: number) {
  return Array.from({ length }, (_, index) => `${prefix}${index}`);
}

function selectedIds(store: ReturnType<typeof createSelectionStore>) {
  return [...store.getState().selected.keys()];
}

function selectingStore({ cap = 100, loaded }: { cap?: number; loaded: string[] }) {
  const store = createSelectionStore({ cap });
  store.publishLoaded({ isTransitioning: false, items: itemsOf(...loaded) });
  store.enter();
  return store;
}

describe("createSelectionStore", () => {
  it("keeps selected items when other results are loaded", () => {
    const store = selectingStore({ loaded: ["a", "b"] });
    store.toggle("a");

    store.publishLoaded({ isTransitioning: true, items: [] });
    store.publishLoaded({ isTransitioning: false, items: itemsOf("c") });

    expect(selectedIds(store)).toEqual(["a"]);
    expect(summarizeSelection(store.getState())).toMatchObject({
      loadedSelectedIds: [],
      outsideIds: ["a"],
      selectedCount: 1,
    });
  });

  it("subtracts only loaded items when everything loaded is already selected", () => {
    const store = selectingStore({ loaded: ["a", "b"] });
    store.toggleLoaded();
    store.publishLoaded({ isTransitioning: false, items: itemsOf("c", "d") });
    store.toggleLoaded();
    expect(selectedIds(store)).toEqual(["a", "b", "c", "d"]);

    store.toggleLoaded();

    expect(selectedIds(store)).toEqual(["a", "b"]);
  });

  it("adds nothing silently when the loaded items do not all fit", () => {
    const store = selectingStore({ cap: 100, loaded: range("first", 90) });
    store.toggleLoaded();
    store.publishLoaded({ isTransitioning: false, items: itemsOf(...range("next", 30)) });

    store.toggleLoaded();
    expect(store.getState().selected.size).toBe(90);
    expect(summarizeSelection(store.getState()).overflow).toEqual({
      fittingCount: 10,
      missingCount: 30,
    });

    store.addFitting(store.getState().loadedRevision);
    expect(selectedIds(store).slice(90)).toEqual(range("next", 10));
  });

  it("ignores an overflow choice made for results that have changed since", () => {
    const store = selectingStore({ cap: 1, loaded: ["a", "b"] });
    const { loadedRevision } = store.getState();
    store.publishLoaded({ isTransitioning: false, items: itemsOf("c", "d") });

    store.addFitting(loadedRevision);

    expect(selectedIds(store)).toEqual([]);
  });

  it("allows deselecting but not adding at the limit and while results change", () => {
    const store = selectingStore({ cap: 2, loaded: ["a", "b", "c"] });
    store.toggle("a");
    store.toggle("b");
    store.toggle("c");
    expect(selectedIds(store)).toEqual(["a", "b"]);

    store.publishLoaded({ isTransitioning: true, items: [] });
    store.toggle("a");
    store.toggle("c");
    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("clears without leaving the mode and forgets the selection on exit", () => {
    const store = selectingStore({ loaded: ["a"] });
    store.toggle("a");
    store.clear();
    expect(store.getState()).toMatchObject({ mode: true });
    expect(selectedIds(store)).toEqual([]);

    store.toggle("a");
    store.exit();
    store.enter();
    expect(selectedIds(store)).toEqual([]);
  });

  it("freezes changes while an action is running", () => {
    const store = selectingStore({ loaded: ["a", "b"] });
    store.toggle("a");
    store.setLocked(true);

    store.toggle("b");
    store.toggleLoaded();
    store.clear();
    store.exit();

    expect(store.getState().mode).toBe(true);
    expect(selectedIds(store)).toEqual(["a"]);
  });

  it("does not own a result after the mode was left or the collection unmounted", () => {
    const store = selectingStore({ loaded: ["a"] });
    const { generation } = store.getState();
    expect(store.isOwner(generation)).toBe(true);

    store.exit();
    store.enter();
    expect(store.isOwner(generation)).toBe(false);

    const next = store.getState().generation;
    store.setAlive(false);
    expect(store.isOwner(next)).toBe(false);
  });

  it("remembers the version an item had when it was selected", () => {
    const store = createSelectionStore({ cap: 5 });
    store.publishLoaded({ isTransitioning: false, items: [{ id: "a", version: "1" }] });
    store.enter();
    store.toggle("a");

    store.publishLoaded({ isTransitioning: false, items: [{ id: "a", version: "2" }] });

    expect(store.getState().selected.get("a")).toBe("1");
  });
});
