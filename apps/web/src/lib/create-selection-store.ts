import type { Nullable } from "@app/shared";
import type { StoreApi } from "zustand/vanilla";

import { createStore } from "zustand/vanilla";

export type LoadedItem = { id: string; version?: string };

export type SelectionOverflow = { fittingCount: number; missingCount: number };

export type SelectionState = {
  cap: number;
  generation: number;
  isAlive: boolean;
  isLocked: boolean;
  isTransitioning: boolean;
  loaded: readonly LoadedItem[];
  loadedRevision: number;
  mode: boolean;
  selected: ReadonlyMap<string, string | undefined>;
};

export type SelectionStore = StoreApi<SelectionState> & {
  addFitting: (loadedRevision: number) => void;
  clear: () => void;
  enter: () => void;
  exit: () => void;
  isOwner: (generation: number) => boolean;
  prune: (ids: readonly string[]) => void;
  publishLoaded: (input: { isTransitioning: boolean; items: readonly LoadedItem[] }) => void;
  setAlive: (isAlive: boolean) => void;
  setLocked: (isLocked: boolean) => void;
  toggle: (id: string) => void;
  toggleLoaded: () => void;
};

export type SelectionSummary = {
  isAllLoadedSelected: boolean;
  loadedCount: number;
  loadedSelectedIds: readonly string[];
  outsideIds: readonly string[];
  overflow: Nullable<SelectionOverflow>;
  selectedCount: number;
};

export function createSelectionStore({ cap }: { cap: number }): SelectionStore {
  const store = createStore<SelectionState>(() => ({
    cap,
    generation: 0,
    isAlive: true,
    isLocked: false,
    isTransitioning: false,
    loaded: [],
    loadedRevision: 0,
    mode: false,
    selected: new Map(),
  }));

  function add(items: readonly LoadedItem[]) {
    const { selected } = store.getState();
    const next = new Map(selected);
    for (const { id, version } of items) next.set(id, version);
    if (next.size === selected.size || next.size > cap) return;
    store.setState({ selected: next });
  }

  function remove(ids: readonly string[]) {
    const { selected } = store.getState();
    const next = new Map(selected);
    for (const id of ids) next.delete(id);
    if (next.size !== selected.size) store.setState({ selected: next });
  }

  function restart(mode: boolean) {
    store.setState(({ generation }) => ({
      generation: generation + 1,
      mode,
      selected: new Map(),
    }));
  }

  return {
    ...store,
    addFitting: (loadedRevision) => {
      const state = store.getState();
      if (!canAdd(state) || state.loadedRevision !== loadedRevision) return;
      add(unselectedLoaded(state).slice(0, state.cap - state.selected.size));
    },
    clear: () => {
      const { isLocked, selected } = store.getState();
      if (!isLocked && selected.size > 0) store.setState({ selected: new Map() });
    },
    enter: () => restart(true),
    exit: () => {
      if (!store.getState().isLocked) restart(false);
    },
    isOwner: (generation) => {
      const state = store.getState();
      return state.isAlive && state.mode && state.generation === generation;
    },
    prune: remove,
    publishLoaded: ({ isTransitioning, items }) => {
      const state = store.getState();
      if (isTransitioning) {
        if (!state.isTransitioning) store.setState({ isTransitioning: true });
        return;
      }
      if (!state.isTransitioning && isSameLoaded(state.loaded, items)) return;
      store.setState({
        isTransitioning: false,
        loaded: items,
        loadedRevision: state.loadedRevision + 1,
      });
    },
    setAlive: (isAlive) => {
      if (isAlive) store.setState({ isAlive: true });
      else store.setState({ isAlive: false, isLocked: false, mode: false, selected: new Map() });
    },
    setLocked: (isLocked) => store.setState({ isLocked }),
    toggle: (id) => {
      const state = store.getState();
      if (state.isLocked) return;
      if (state.selected.has(id)) {
        remove([id]);
        return;
      }
      const item = state.loaded.find((loaded) => loaded.id === id);
      if (canAdd(state) && item !== undefined) add([item]);
    },
    toggleLoaded: () => {
      const state = store.getState();
      if (state.isLocked) return;
      const missing = unselectedLoaded(state);
      if (missing.length === 0) {
        remove(state.loaded.map(({ id }) => id));
        return;
      }
      if (canAdd(state)) add(missing);
    },
  };
}

export function isSelectionFull({ cap, selected }: SelectionState): boolean {
  return selected.size >= cap;
}

export function summarizeSelection(state: SelectionState): SelectionSummary {
  const { cap, loaded, selected } = state;
  const loadedIds = new Set(loaded.map(({ id }) => id));
  const missingCount = unselectedLoaded(state).length;
  const remaining = cap - selected.size;
  const loadedSelectedIds = loaded.flatMap(({ id }) => (selected.has(id) ? [id] : []));

  return {
    isAllLoadedSelected: loaded.length > 0 && missingCount === 0,
    loadedCount: loaded.length,
    loadedSelectedIds,
    outsideIds: [...selected.keys()].filter((id) => !loadedIds.has(id)),
    overflow:
      remaining > 0 && missingCount > remaining ? { fittingCount: remaining, missingCount } : null,
    selectedCount: selected.size,
  };
}

function canAdd(state: SelectionState): boolean {
  return state.mode && !state.isLocked && !state.isTransitioning && !isSelectionFull(state);
}

function isSameLoaded(left: readonly LoadedItem[], right: readonly LoadedItem[]): boolean {
  return (
    left.length === right.length &&
    left.every(({ id, version }, index) => {
      const other = right[index];
      return other !== undefined && other.id === id && other.version === version;
    })
  );
}

function unselectedLoaded({ loaded, selected }: SelectionState): LoadedItem[] {
  return loaded.filter(({ id }) => !selected.has(id));
}
