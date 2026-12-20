import { create } from "zustand";

type SelectionState = {
  clear: () => void;
  deselect: (ids: readonly string[]) => void;
  enterSelection: () => void;
  exitSelection: () => void;
  selectAll: (ids: string[]) => void;
  selectedIds: Set<string>;
  selectionMode: boolean;
  setAvailable: (ids: string[]) => void;
  toggle: (id: string) => void;
};

export function createSelectionStore() {
  return create<SelectionState>((set) => ({
    clear: () =>
      set((state) => (state.selectedIds.size === 0 ? state : { selectedIds: new Set<string>() })),
    deselect: (ids) =>
      set((state) => {
        const next = new Set(state.selectedIds);
        for (const id of ids) next.delete(id);
        return next.size === state.selectedIds.size ? state : { selectedIds: next };
      }),
    enterSelection: () => set({ selectionMode: true }),
    exitSelection: () => set({ selectedIds: new Set<string>(), selectionMode: false }),
    selectAll: (ids) => set({ selectedIds: new Set(ids) }),
    selectedIds: new Set<string>(),
    selectionMode: false,
    setAvailable: (ids) =>
      set((state) => {
        if (state.selectedIds.size === 0) return state;
        const available = new Set(ids);
        const next = new Set<string>();
        for (const id of state.selectedIds) {
          if (available.has(id)) next.add(id);
        }
        return next.size === state.selectedIds.size ? state : { selectedIds: next };
      }),
    toggle: (id) =>
      set((state) => {
        const next = new Set(state.selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return { selectedIds: next };
      }),
  }));
}
