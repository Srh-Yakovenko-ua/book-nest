"use client";

import type { Nullable, OwnSpeciesView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import {
  CLEAN_CLOSE_GUARD_DRAFT,
  type CloseGuardDraft,
  useReportCloseGuardDraft,
} from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { assertNever } from "@/lib/assert-never";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { OwnSpeciesChange } from "../model/own-species-change";
import type { OwnSpeciesFilters } from "../model/own-species-filters";
import type { SpeciesSelection } from "../model/species-selection";

import { OWN_SPECIES_FILTERS } from "../model/own-species-filters";
import { DeleteOwnSpeciesPanel } from "./delete-own-species-panel";
import { MergeOwnSpeciesPanel } from "./merge-own-species-panel";
import { OwnSpeciesList } from "./own-species-list";
import { RenameOwnSpeciesPanel } from "./rename-own-species-panel";

type ManageOwnSpeciesDialogProps = {
  onChange: (change: OwnSpeciesChange) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type ManageView =
  | { kind: "delete"; species: OwnSpeciesView }
  | { kind: "list"; returnFocusTo: Nullable<string> }
  | { kind: "merge"; species: OwnSpeciesView; target: Nullable<SpeciesSelection> }
  | { kind: "rename"; species: OwnSpeciesView };

const LIST_VIEW = { kind: "list", returnFocusTo: null } as const satisfies ManageView;

export function ManageOwnSpeciesDialog({
  onChange,
  onOpenChange,
  open,
}: ManageOwnSpeciesDialogProps) {
  const t = useTranslations("species.manage");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description")}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("title")}
    >
      <ManageViewBody onChange={onChange} onDraftChange={form.onDraftChange} />
    </FormDialogFrame>
  );
}

function ManageViewBody({
  onChange,
  onDraftChange,
}: Pick<FormDialogControls, "onDraftChange"> & Pick<ManageOwnSpeciesDialogProps, "onChange">) {
  const [view, setView] = useState<ManageView>(LIST_VIEW);
  const [filters, setFilters] = useState<OwnSpeciesFilters>(OWN_SPECIES_FILTERS.none);
  const [busy, setBusy] = useState(false);
  const [renameDraft, setRenameDraft] = useState<CloseGuardDraft>(CLEAN_CLOSE_GUARD_DRAFT);

  useReportCloseGuardDraft(onDraftChange, {
    ...renameDraft,
    isPending: busy || renameDraft.isPending,
  });

  const returnToList = (speciesId: string) => setView({ kind: "list", returnFocusTo: speciesId });
  const mergeInto = (species: OwnSpeciesView, target: Nullable<SpeciesSelection>) =>
    setView({ kind: "merge", species, target });

  switch (view.kind) {
    case "delete":
      return (
        <DeleteOwnSpeciesPanel
          busy={busy}
          key={view.species.id}
          onBack={() => returnToList(view.species.id)}
          onBusyChange={setBusy}
          onDeleted={() => {
            onChange({ kind: "deleted", speciesId: view.species.id });
            returnToList(view.species.id);
          }}
          onMergeInstead={() => mergeInto(view.species, null)}
          species={view.species}
        />
      );
    case "list":
      return (
        <FormDialogBody>
          <OwnSpeciesList
            filters={filters}
            onDelete={(species) => setView({ kind: "delete", species })}
            onFiltersChange={setFilters}
            onMerge={(species) => mergeInto(species, null)}
            onRename={(species) => setView({ kind: "rename", species })}
            returnFocusTo={view.returnFocusTo}
          />
        </FormDialogBody>
      );
    case "merge":
      return (
        <MergeOwnSpeciesPanel
          busy={busy}
          initialTarget={view.target}
          key={view.species.id}
          onBack={() => returnToList(view.species.id)}
          onBusyChange={setBusy}
          onMerged={(target) => {
            onChange({ kind: "merged", sourceId: view.species.id, target });
            returnToList(view.species.id);
          }}
          species={view.species}
        />
      );
    case "rename":
      return (
        <RenameOwnSpeciesPanel
          key={view.species.id}
          onBack={() => returnToList(view.species.id)}
          onDraftChange={setRenameDraft}
          onMergeInto={(target) => mergeInto(view.species, target)}
          onRenamed={(species) => {
            onChange({ kind: "renamed", species });
            returnToList(species.id);
          }}
          species={view.species}
        />
      );
    default:
      return assertNever(view);
  }
}
