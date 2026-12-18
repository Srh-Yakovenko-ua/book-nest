import type { Nullable } from "@app/shared";

import { create } from "zustand";

type ListHeadingFocusState = {
  clear: () => void;
  listId: Nullable<string>;
  request: (listId: string) => void;
};

export const useListHeadingFocusStore = create<ListHeadingFocusState>()((set) => ({
  clear: () => set({ listId: null }),
  listId: null,
  request: (listId) => set({ listId }),
}));
