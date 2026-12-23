"use client";

import type { Nullable, TagCatalogListItem } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { TagFormValues } from "../model/tag-form";

import { readFreshTag } from "../api/read-fresh-tag";
import { tagChangeEffects } from "../api/tag-change-effects";
import { useUpdateTag } from "../api/use-update-tag";
import { useTagRejection } from "../hooks/use-tag-rejection";
import { toTagUpdatePatch } from "../model/tag-form";
import { TagForm, type TagFormApi } from "./tag-form";

type EditTagDialogProps = {
  onCloseAutoFocus: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  tag: Nullable<TagCatalogListItem>;
};

export function EditTagDialog({ onCloseAutoFocus, onOpenChange, tag }: EditTagDialogProps) {
  const t = useTranslations("tags.tagDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open: tag !== null });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("editSubtitle")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("editTitle")}
    >
      {tag === null ? null : <EditTagForm {...dialog.form} key={tag.id} tag={tag} />}
    </FormDialogFrame>
  );
}

function EditTagForm({
  onCancel,
  onDone,
  onDraftChange,
  tag,
}: FormDialogControls & { tag: TagCatalogListItem }) {
  const t = useTranslations("tags.tagDialog");
  const tErrors = useTranslations("tags.errors");
  const tForm = useTranslations("common.form");
  const queryClient = useQueryClient();
  const updateTag = useUpdateTag();
  const outcome = useSubmissionOutcome();
  const explainRejection = useTagRejection();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(tag);

  function save(values: TagFormValues, form: TagFormApi) {
    if (outcome.isUnresolved) return;
    const input = toTagUpdatePatch(values, baseline);
    if (Object.keys(input).length === 0) return;
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error, form));
        else toast.error(tErrors("updateFailed"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(t("editSuccess"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline((previous) => ({ ...previous, ...values }));
        setHasLaterInput(true);
      },
      readInput: () => form.getValues(),
      refreshVerified: () => tagChangeEffects.tagsChanged(queryClient, { change: "updated" }),
      verify: async () => {
        const saved = await readFreshTag({ id: tag.id, name: values.name });
        if (saved === null) return false;
        const remaining = toTagUpdatePatch(values, saved);
        return !Object.keys(input).some((field) => field in remaining);
      },
      write: () => updateTag.mutateAsync({ id: tag.id, input }),
    });
  }

  return (
    <TagForm
      defaults={{
        color: baseline.color,
        description: baseline.description ?? "",
        name: baseline.name,
        type: baseline.type,
      }}
      formError={formError}
      hasLaterInput={hasLaterInput}
      mode="edit"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={save}
      outcome={outcome}
      submitLabel={tForm("save")}
    />
  );
}
