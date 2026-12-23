"use client";

import type { Nullable } from "@app/shared";

import { normalizeName } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DuplicateNameChoice } from "@/components/duplicate-name-choice";
import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import { findListByName } from "@/features/lists/api/find-list-by-name";
import { ListForm, type ListFormApi } from "@/features/lists/components/list-form";
import {
  EMPTY_LIST_FORM,
  type ListFormValues,
  toNewListInput,
} from "@/features/lists/model/list-form";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useMountedRef } from "@/hooks/use-mounted-ref";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import type { ListDraft } from "../model/book-organization-fields";

export type ExistingListChoice = { id: string; name: string };

type CreateListDialogProps = DeferredListActions & {
  commitsWith?: "book" | "selection";
  drafts: readonly ListDraft[];
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type DeferredListActions = {
  onConfirm: (draft: ListDraft) => void;
  onSelectExisting: (list: ExistingListChoice) => void;
};

type DuplicateList = { existing: Nullable<ExistingListChoice>; form: ListFormApi };

export function CreateListDialog({
  commitsWith = "book",
  drafts,
  onConfirm,
  onOpenChange,
  onSelectExisting,
  open,
}: CreateListDialogProps) {
  const t = useTranslations("common.form.deferred");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t(commitsWith === "book" ? "hint" : "selectionHint")}
      size="standard"
      title={t("newList")}
    >
      <CreateListForm
        {...dialog.form}
        drafts={drafts}
        onConfirm={onConfirm}
        onSelectExisting={onSelectExisting}
      />
    </FormDialogFrame>
  );
}

function CreateListForm({
  drafts,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
  onSelectExisting,
}: DeferredListActions & FormDialogControls & { drafts: readonly ListDraft[] }) {
  const t = useTranslations("common.form");
  const mountedRef = useMountedRef();
  const isCheckingRef = useRef(false);
  const [isChecking, setChecking] = useState(false);
  const [hasCheckFailed, setCheckFailed] = useState(false);
  const [duplicate, setDuplicate] = useState<Nullable<DuplicateList>>(null);

  async function addDraft(values: ListFormValues, form: ListFormApi) {
    if (isCheckingRef.current) return;
    setCheckFailed(false);
    setDuplicate(null);
    const isDrafted = drafts.some(
      (draft) => normalizeName(draft.name) === normalizeName(values.name),
    );
    if (isDrafted) {
      setDuplicate({ existing: null, form });
      return;
    }
    const session = captureSession();
    isCheckingRef.current = true;
    setChecking(true);
    try {
      const existing = await findListByName(values.name);
      if (!mountedRef.current || !isCurrentSession(session)) return;
      if (existing !== null) {
        setDuplicate({ existing: { id: existing.id, name: existing.name }, form });
        return;
      }
      onConfirm(toNewListInput(values));
      onDone();
    } catch {
      if (mountedRef.current) setCheckFailed(true);
    } finally {
      isCheckingRef.current = false;
      if (mountedRef.current) setChecking(false);
    }
  }

  function resolveDuplicate({ existing }: DuplicateList) {
    if (existing !== null) onSelectExisting(existing);
    onDone();
  }

  return (
    <ListForm
      defaults={EMPTY_LIST_FORM}
      mode="create"
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={(values, form) => void addDraft(values, form)}
      outcome={{ isBusy: isChecking, isUnresolved: false, notice: null }}
      submitLabel={t("deferred.addToDraft")}
    >
      {hasCheckFailed ? <FormBanner variant="error">{t("errors.load")}</FormBanner> : null}
      {duplicate === null ? null : (
        <DuplicateNameChoice
          message={t("duplicate.list")}
          onRename={() => {
            setDuplicate(null);
            duplicate.form.setFocus("name", { shouldSelect: true });
          }}
          onSelect={() => resolveDuplicate(duplicate)}
        />
      )}
    </ListForm>
  );
}
