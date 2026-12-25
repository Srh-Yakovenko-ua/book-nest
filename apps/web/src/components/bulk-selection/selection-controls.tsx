"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { RETURN_FOCUS_ATTRIBUTE } from "@/hooks/use-dialog-return-focus";
import { isSelectionFull } from "@/lib/create-selection-store";
import { isNothingFocused } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

import { useSelection, useSelectionContext, useSelectionSummary } from "./selection-context";

const TEXT_ENTRY_SELECTOR = "input:not([type=checkbox]):not([type=radio]), textarea, select";

const LIMIT_KEY = {
  books: "limitReachedBooks",
  shipments: "limitReachedShipments",
} as const;

const SELECT_ALL_KEY = {
  books: "selectAllLoaded",
  shipments: "selectAllShipments",
} as const;

export function SelectionHeader() {
  const t = useTranslations("common.bulkSelection.mode");
  const { barId, store, unit } = useSelectionContext();
  const mode = useSelection((state) => state.mode);
  const isLocked = useSelection((state) => state.isLocked);
  const isTransitioning = useSelection((state) => state.isTransitioning);
  const isFull = useSelection(isSelectionFull);
  const cap = useSelection((state) => state.cap);
  const loadedRevision = useSelection((state) => state.loadedRevision);
  const summary = useSelectionSummary();
  const checkboxId = useId();
  const noteId = useId();

  if (!mode) return null;

  const { isAllLoadedSelected, loadedCount, loadedSelectedIds, overflow, selectedCount } = summary;
  const isBlockedByCap = isFull && !isAllLoadedSelected && loadedCount > 0;
  const note = noteText();

  function noteText() {
    if (isTransitioning) return t("loading");
    if (loadedCount === 0) return t("noLoaded");
    if (isBlockedByCap) return t(LIMIT_KEY[unit], { max: cap });
    return null;
  }

  function label() {
    if (isAllLoadedSelected) return t("deselectLoaded", { count: loadedCount });
    if (overflow !== null) {
      return t("selectFirst", { count: overflow.fittingCount, total: overflow.missingCount });
    }
    return t(SELECT_ALL_KEY[unit], { count: loadedCount });
  }

  function checkedState() {
    if (isAllLoadedSelected) return true;
    return loadedSelectedIds.length > 0 ? "indeterminate" : false;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 rounded-xl border border-border bg-card px-3 py-1">
        <label
          className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 text-sm font-medium text-ink has-disabled:cursor-not-allowed"
          htmlFor={checkboxId}
        >
          <Checkbox
            aria-describedby={note === null ? undefined : noteId}
            checked={checkedState()}
            className="size-5"
            disabled={
              isLocked ||
              loadedCount === 0 ||
              isBlockedByCap ||
              (isTransitioning && !isAllLoadedSelected)
            }
            id={checkboxId}
            onCheckedChange={() => {
              if (overflow === null) store.toggleLoaded();
              else store.addFitting(loadedRevision);
            }}
          />
          <span className="min-w-0 wrap-anywhere">{label()}</span>
        </label>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("limit", { count: selectedCount, max: cap })}
          </span>
          {selectedCount > 0 ? (
            <Button
              className="min-h-11"
              onClick={() => document.getElementById(barId)?.focus()}
              size="sm"
              variant="ghost"
            >
              {t("jump")}
              <UiIcon aria-hidden name="arrow-down" size={14} />
            </Button>
          ) : null}
        </div>
      </div>
      <p
        aria-live="polite"
        className={
          note === null
            ? "sr-only"
            : isBlockedByCap
              ? "rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
              : "text-sm text-muted-foreground"
        }
        id={noteId}
      >
        {note}
      </p>
    </div>
  );
}

export function SelectionModeToggle({ enterLabel }: { enterLabel?: string }) {
  const t = useTranslations("common.bulkSelection.mode");
  const { store, toggleId } = useSelectionContext();
  const mode = useSelection((state) => state.mode);
  const isLocked = useSelection((state) => state.isLocked);

  const leaveOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || isLocked) return;
    if (event.target instanceof Element && event.target.closest(TEXT_ENTRY_SELECTOR)) return;
    store.exit();
    requestAnimationFrame(() => {
      if (isNothingFocused()) document.getElementById(toggleId)?.focus();
    });
  });

  useEffect(() => {
    if (!mode) return;
    const handleKeyDown = (event: KeyboardEvent) => leaveOnEscape(event);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode]);

  return (
    <Button
      className={cn("h-10 max-sm:h-11", FIELD_TRIGGER_BORDER)}
      disabled={isLocked}
      id={toggleId}
      {...(mode ? { [RETURN_FOCUS_ATTRIBUTE]: "" } : {})}
      onClick={mode ? store.exit : store.enter}
      variant={mode ? "secondary" : "outline"}
    >
      <UiIcon aria-hidden name={mode ? "check" : "check-check"} size={16} />
      {mode ? t("done") : (enterLabel ?? t("enter"))}
    </Button>
  );
}
