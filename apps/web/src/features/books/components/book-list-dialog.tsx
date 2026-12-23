"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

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

type BookListDialogProps = {
  bookCount: number;
  onConfirm: (input: { listIds: string[]; newLists: ListDraft[] }) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function BookListDialog({ bookCount, onConfirm, onOpenChange, open }: BookListDialogProps) {
  const t = useTranslations("books.library.listDialog");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description", { count: bookCount })}
      initialFocus={focusDialogContent}
      size="standard"
      title={t("title")}
    >
      <BookListForm {...form} onConfirm={onConfirm} />
    </FormDialogFrame>
  );
}

function BookListForm({
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
}: FormDialogControls & Pick<BookListDialogProps, "onConfirm">) {
  const t = useTranslations("books.library.listDialog");
  const listFieldId = useId();
  const isRunningRef = useRef(false);
  const [listIds, setListIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const atMax = listIds.length + drafts.length >= BOOK_LIST_IDS_MAX;
  const atDraftsMax = drafts.length >= BOOK_NEW_LISTS_MAX;
  const hasSelection = listIds.length > 0 || drafts.length > 0;

  useReportCloseGuardDraft(onDraftChange, { isDirty: hasSelection, isPending: isSubmitting });

  async function handleConfirm() {
    if (!hasSelection || isRunningRef.current) return;
    isRunningRef.current = true;
    setIsSubmitting(true);
    try {
      await onConfirm({ listIds, newLists: drafts });
      onDone();
    } catch {
      return;
    } finally {
      isRunningRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <FormDialogForm isBusy={isSubmitting} onSubmit={() => void handleConfirm()}>
        <FormDialogBody>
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
          isSubmitDisabled={!hasSelection}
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
