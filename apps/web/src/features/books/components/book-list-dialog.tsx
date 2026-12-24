"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import type { BulkFormDialogProps } from "@/components/bulk-selection/use-bulk-form";

import { SelectionScopeField } from "@/components/bulk-selection/selection-scope";
import { useBulkForm } from "@/components/bulk-selection/use-bulk-form";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { ListDraft } from "../model/book-organization-fields";

import { BOOK_LIST_IDS_MAX, BOOK_NEW_LISTS_MAX } from "../model/book-organization-fields";
import { CreateListDialog } from "./create-list-dialog";
import { ListMultiselect } from "./list-multiselect";

type BookListDialogProps = BulkFormDialogProps<{ listIds: string[]; newLists: ListDraft[] }>;

export function BookListDialog(props: BookListDialogProps) {
  const t = useTranslations("books.library.listDialog");
  const { form, frame } = useFormDialog({ onClose: props.onClose, open: true });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description", { count: props.candidates.allIds.length })}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("bulkTitle")}
    >
      <BookListForm {...form} {...props} />
    </FormDialogFrame>
  );
}

function BookListForm({
  candidates,
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: BookListDialogProps & FormDialogControls) {
  const t = useTranslations("books.library.listDialog");
  const listFieldId = useId();
  const [listIds, setListIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  const { isSubmitting, scopeField, submit, targetIds } = useBulkForm({ candidates, onDone });
  const [createOpen, setCreateOpen] = useState(false);

  const atMax = listIds.length + drafts.length >= BOOK_LIST_IDS_MAX;
  const atDraftsMax = drafts.length >= BOOK_NEW_LISTS_MAX;
  const hasSelection = listIds.length > 0 || drafts.length > 0;

  useReportCloseGuardDraft(onDraftChange, { isDirty: hasSelection, isPending: isSubmitting });

  return (
    <>
      <FormDialogForm
        isBusy={isSubmitting}
        onSubmit={() => {
          if (hasSelection) void submit((ids) => onConfirm(ids, { listIds, newLists: drafts }));
        }}
      >
        <FormDialogBody>
          <SelectionScopeField {...scopeField} />
          <Label htmlFor={listFieldId}>{t("listsLabel")}</Label>
          <ListMultiselect
            disabled={isSubmitting}
            drafts={drafts}
            id={listFieldId}
            listIds={listIds}
            onChange={(next) => {
              setListIds(next.listIds);
              setDrafts(next.newLists);
            }}
          />

          <Button
            className="self-start"
            disabled={atMax || atDraftsMax || isSubmitting}
            onClick={() => setCreateOpen(true)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <UiIcon name="plus" size={16} />
            {t("createList")}
          </Button>
        </FormDialogBody>
        <FormDialogFooter
          isBusy={isSubmitting}
          isSubmitDisabled={targetIds === null || !hasSelection}
          onCancel={onCancel}
          submitLabel={t("confirm")}
        />
      </FormDialogForm>

      <CreateListDialog
        commitsWith="selection"
        drafts={drafts}
        onConfirm={(draft) => setDrafts((current) => [...current, draft])}
        onOpenChange={setCreateOpen}
        onSelectExisting={({ id }) =>
          setListIds((current) => (current.includes(id) ? current : [...current, id]))
        }
        open={createOpen}
      />
    </>
  );
}
