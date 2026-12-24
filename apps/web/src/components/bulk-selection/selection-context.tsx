"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { createContext, use, useEffect, useId, useState } from "react";
import { useStore } from "zustand";

import type { LoadedItem, SelectionState, SelectionStore } from "@/lib/create-selection-store";

import { createSelectionStore, summarizeSelection } from "@/lib/create-selection-store";

export type SelectionUnit = "books" | "shipments";

type SelectionContextValue = {
  barId: string;
  store: SelectionStore;
  toggleId: string;
  unit: SelectionUnit;
};

const SelectionContext = createContext<Nullable<SelectionContextValue>>(null);

export function SelectionProvider({
  cap,
  children,
  unit,
}: {
  cap: number;
  children: ReactNode;
  unit: SelectionUnit;
}) {
  const [store] = useState(() => createSelectionStore({ cap }));
  const barId = useId();
  const toggleId = useId();

  useEffect(() => {
    store.setAlive(true);
    return () => store.setAlive(false);
  }, [store]);

  return <SelectionContext value={{ barId, store, toggleId, unit }}>{children}</SelectionContext>;
}

export function usePublishLoaded({
  isTransitioning,
  items,
}: {
  isTransitioning: boolean;
  items: readonly LoadedItem[];
}) {
  const { store } = useSelectionContext();

  useEffect(() => {
    store.publishLoaded({ isTransitioning, items });
  });
}

export function useSelection<T>(selector: (state: SelectionState) => T): T {
  return useStore(useSelectionContext().store, selector);
}

export function useSelectionContext(): SelectionContextValue {
  const value = use(SelectionContext);
  if (value === null) throw new Error("Selection components need a SelectionProvider");
  return value;
}

export function useSelectionSummary() {
  return summarizeSelection(useStore(useSelectionContext().store));
}
