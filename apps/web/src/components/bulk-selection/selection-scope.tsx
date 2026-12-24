"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import type { SelectionState } from "@/lib/create-selection-store";

import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { SelectionUnit } from "./selection-context";

export type SelectionCandidates = {
  allIds: readonly string[];
  loadedIds: readonly string[];
  unit: SelectionUnit;
};

export type SelectionScope = "all" | "loaded";

const SCOPE_TITLE_KEY = { books: "booksTitle", shipments: "shipmentsTitle" } as const;

type SelectionScopeDialogProps = {
  candidates: SelectionCandidates;
  onClose: () => void;
  onConfirm: (ids: readonly string[]) => void;
  title: string;
};

export function captureCandidates(state: SelectionState, unit: SelectionUnit): SelectionCandidates {
  const loadedIds = state.loaded.flatMap(({ id }) => (state.selected.has(id) ? [id] : []));
  return { allIds: [...state.selected.keys()], loadedIds, unit };
}

export function hasOutsideCandidates({ allIds, loadedIds }: SelectionCandidates): boolean {
  return allIds.length > loadedIds.length;
}

export function SelectionScopeDialog({
  candidates,
  onClose,
  onConfirm,
  title,
}: SelectionScopeDialogProps) {
  const { form, frame } = useFormDialog({ onClose, open: true });

  return (
    <FormDialogFrame {...frame} initialFocus={focusDialogContent} size="standard" title={title}>
      <SelectionScopeForm {...form} candidates={candidates} onConfirm={onConfirm} />
    </FormDialogFrame>
  );
}

export function SelectionScopeField({
  candidates,
  onChange,
  value,
}: {
  candidates: SelectionCandidates;
  onChange: (scope: SelectionScope) => void;
  value: Nullable<SelectionScope>;
}) {
  const t = useTranslations("common.bulkSelection.scope");
  const titleId = useId();
  const allId = useId();
  const loadedId = useId();
  const total = candidates.allIds.length;
  const loaded = candidates.loadedIds.length;
  const outside = total - loaded;

  if (outside === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-ink" id={titleId}>
          {t(SCOPE_TITLE_KEY[candidates.unit])}
        </p>
        <p className="text-sm text-muted-foreground">{t("context", { count: total, outside })}</p>
      </div>
      <RadioGroup
        aria-labelledby={titleId}
        onValueChange={(next) => onChange(next === "all" ? "all" : "loaded")}
        value={value}
      >
        <label
          className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm has-data-checked:border-primary"
          htmlFor={allId}
        >
          <RadioGroupItem className="mt-0.5" id={allId} value="all" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-ink">{t("all", { count: total })}</span>
            <span className="text-muted-foreground">{t("allHint", { outside })}</span>
          </span>
        </label>
        {loaded > 0 ? (
          <label
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm has-data-checked:border-primary"
            htmlFor={loadedId}
          >
            <RadioGroupItem className="mt-0.5" id={loadedId} value="loaded" />
            <span className="font-medium text-ink">{t("loaded", { count: loaded })}</span>
          </label>
        ) : null}
      </RadioGroup>
      {value === null ? <p className="text-sm text-muted-foreground">{t("required")}</p> : null}
    </div>
  );
}

export function useSelectionScope(candidates: SelectionCandidates) {
  const [scope, setScope] = useState<Nullable<SelectionScope>>(null);

  return {
    field: { candidates, onChange: setScope, value: scope },
    targetIds: scopedIds({ candidates, scope }),
  };
}

function scopedIds({
  candidates,
  scope,
}: {
  candidates: SelectionCandidates;
  scope: Nullable<SelectionScope>;
}): Nullable<readonly string[]> {
  if (!hasOutsideCandidates(candidates) || scope === "all") return candidates.allIds;
  return scope === "loaded" ? candidates.loadedIds : null;
}

function SelectionScopeForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
}: FormDialogControls & Pick<SelectionScopeDialogProps, "candidates" | "onConfirm">) {
  const t = useTranslations("common.bulkSelection.form");
  const scope = useSelectionScope(candidates);
  const { targetIds } = scope;

  return (
    <FormDialogForm
      onSubmit={() => {
        if (targetIds === null) return;
        onDone();
        onConfirm(targetIds);
      }}
    >
      <FormDialogBody>
        <SelectionScopeField {...scope.field} />
      </FormDialogBody>
      <FormDialogFooter
        isSubmitDisabled={targetIds === null}
        onCancel={onCancel}
        submitLabel={t("apply")}
      />
    </FormDialogForm>
  );
}
