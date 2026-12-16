"use client";

import type { Nullable, TagColor } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { TagChip, TagChipRemoveButton } from "@/components/tag-chip";
import { TruncatedText } from "@/components/truncated-text";

export type ActiveFilterChip = {
  accessibleLabel?: string;
  key: string;
  label: string;
  onRemove: () => void;
  tagColor?: TagColor;
};

type ActiveFilterPillProps = {
  label: string;
  onRemove: () => void;
  removeLabel: string;
};

type ActiveFiltersClearAllProps = {
  children: ReactNode;
  onClick: () => void;
};

type ActiveFiltersProps = {
  chips: ActiveFilterChip[];
  focusFallbackRef?: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
};

type FocusRestore = {
  fallback: Nullable<HTMLElement>;
  index: number;
};

const ACTIVE_FILTERS_FOCUS = {
  fallback: "[data-filter-trigger]",
  removeButton: "button:not([data-slot=active-filters-clear])",
} as const;

export function ActiveFilterPill({ label, onRemove, removeLabel }: ActiveFilterPillProps) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-tag py-0.5 pr-0.5 pl-3 text-sm font-medium text-tag-foreground">
      <TruncatedText text={label} />
      <button
        aria-label={removeLabel}
        className="relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border border-transparent text-tag-foreground opacity-60 transition-[opacity,background-color] after:absolute hover:bg-ink/10 hover:opacity-100 focus-visible:border-ring focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-sm:after:-inset-2.5"
        data-slot="active-filter-remove"
        onClick={onRemove}
        type="button"
      >
        <UiIcon className="size-3" name="x" size={12} />
      </button>
    </span>
  );
}

export function ActiveFilters({ chips, focusFallbackRef, onClearAll }: ActiveFiltersProps) {
  const t = useTranslations("common.filters");
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<Nullable<FocusRestore>>(null);
  const chipKeys = chips.map((chip) => chip.key).join(" ");

  useEffect(() => {
    const restore = pendingFocus.current;
    pendingFocus.current = null;
    if (restore === null || !isFocusLost()) return;
    const removeButtons = Array.from(
      containerRef.current?.querySelectorAll<HTMLElement>(ACTIVE_FILTERS_FOCUS.removeButton) ?? [],
    );
    const fallback = focusFallbackRef === undefined ? restore.fallback : focusFallbackRef.current;
    const target = removeButtons.at(Math.min(restore.index, removeButtons.length - 1)) ?? fallback;
    target?.focus();
  }, [chipKeys, focusFallbackRef]);

  if (chips.length === 0) return null;

  function removeLabelOf(chip: ActiveFilterChip) {
    return t("removeFilter", { label: chip.accessibleLabel ?? chip.label });
  }

  function rememberFocus(index: number) {
    const container = containerRef.current;
    pendingFocus.current = {
      fallback:
        focusFallbackRef !== undefined || container === null
          ? null
          : nearestFilterTrigger(container),
      index,
    };
  }

  function removeChip({ chip, index }: { chip: ActiveFilterChip; index: number }) {
    rememberFocus(index);
    chip.onRemove();
  }

  function clearAll() {
    rememberFocus(0);
    onClearAll();
  }

  return (
    <div
      aria-label={t("activeLabel")}
      className="flex flex-wrap items-center gap-2"
      ref={containerRef}
      role="group"
    >
      {chips.map((chip, index) =>
        chip.tagColor === undefined ? (
          <ActiveFilterPill
            key={chip.key}
            label={chip.label}
            onRemove={() => removeChip({ chip, index })}
            removeLabel={removeLabelOf(chip)}
          />
        ) : (
          <TagChip
            className="py-0.5 pr-1 text-sm"
            color={chip.tagColor}
            key={chip.key}
            name={chip.label}
            trailing={
              <TagChipRemoveButton
                className="size-6 max-sm:after:-inset-2.5"
                label={removeLabelOf(chip)}
                onClick={() => removeChip({ chip, index })}
              />
            }
          />
        ),
      )}
      <ActiveFiltersClearAll onClick={clearAll}>{t("clearAll")}</ActiveFiltersClearAll>
    </div>
  );
}

export function ActiveFiltersClearAll({ children, onClick }: ActiveFiltersClearAllProps) {
  return (
    <button
      className="cursor-pointer rounded-sm border border-transparent px-1 py-0.5 text-sm font-semibold text-error outline-none hover:underline focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:min-h-11"
      data-slot="active-filters-clear"
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function isFocusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

function nearestFilterTrigger(container: HTMLElement): Nullable<HTMLElement> {
  for (let node = container.parentElement; node !== null; node = node.parentElement) {
    const trigger = node.querySelector<HTMLElement>(ACTIVE_FILTERS_FOCUS.fallback);
    if (trigger !== null) return trigger;
  }
  return null;
}
