"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";

import { useSelectionContext } from "./selection-context";

export function usePruneUnavailable(unavailableIds: readonly string[]) {
  const t = useTranslations("common.bulkSelection.review");
  const { store } = useSelectionContext();
  const unavailableKey = unavailableIds.join("\n");

  useEffect(() => {
    if (unavailableKey === "") return;
    const { selected } = store.getState();
    const selectedIds = unavailableKey.split("\n").filter((id) => selected.has(id));
    if (selectedIds.length === 0) return;
    store.prune(selectedIds);
    toast.info(t("unavailablePruned", { count: selectedIds.length }));
  }, [store, t, unavailableKey]);
}
