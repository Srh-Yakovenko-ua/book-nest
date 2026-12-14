"use client";

import type { TagColor } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TagChip, TagChipRemoveButton } from "@/components/tag-chip";
import { TruncatedText } from "@/components/truncated-text";

export type ActiveFilterChip = {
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
  onClearAll: () => void;
};

export function ActiveFilterPill({ label, onRemove, removeLabel }: ActiveFilterPillProps) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-tag py-0.5 pr-0.5 pl-3 text-sm font-medium text-tag-foreground">
      <TruncatedText text={label} />
      <button
        aria-label={removeLabel}
        className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border border-transparent text-tag-foreground opacity-60 transition-[opacity,background-color] hover:bg-ink/10 hover:opacity-100 focus-visible:border-ring focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        data-slot="active-filter-remove"
        onClick={onRemove}
        type="button"
      >
        <UiIcon className="size-3" name="x" size={12} />
      </button>
    </span>
  );
}

export function ActiveFilters({ chips, onClearAll }: ActiveFiltersProps) {
  const t = useTranslations("books.library.activeFilters");

  if (chips.length === 0) return null;

  return (
    <div aria-label={t("label")} className="flex flex-wrap items-center gap-2" role="group">
      {chips.map((chip) =>
        chip.tagColor === undefined ? (
          <ActiveFilterPill
            key={chip.key}
            label={chip.label}
            onRemove={chip.onRemove}
            removeLabel={t("remove", { label: chip.label })}
          />
        ) : (
          <TagChip
            className="py-0.5 pr-1 text-sm"
            color={chip.tagColor}
            key={chip.key}
            name={chip.label}
            trailing={
              <TagChipRemoveButton
                className="size-6"
                label={t("remove", { label: chip.label })}
                onClick={chip.onRemove}
              />
            }
          />
        ),
      )}
      <ActiveFiltersClearAll onClick={onClearAll}>{t("clearAll")}</ActiveFiltersClearAll>
    </div>
  );
}

export function ActiveFiltersClearAll({ children, onClick }: ActiveFiltersClearAllProps) {
  return (
    <button
      className="cursor-pointer rounded-sm border border-transparent px-1 py-0.5 text-sm font-semibold text-error outline-none hover:underline focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}
