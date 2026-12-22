"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useCloseGuard } from "@/hooks/use-close-guard";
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
  const tCommon = useTranslations("common");
  const listFieldId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [listIds, setListIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const atMax = listIds.length + drafts.length >= BOOK_LIST_IDS_MAX;
  const atDraftsMax = drafts.length >= BOOK_NEW_LISTS_MAX;
  const canConfirm = (listIds.length > 0 || drafts.length > 0) && !isSubmitting;
  const guard = useCloseGuard({
    focusFallback: () => contentRef.current?.focus(),
    isDirty: listIds.length > 0 || drafts.length > 0,
    isOpen: open,
    isPending: isSubmitting,
    onClose: () => {
      reset();
      onOpenChange(false);
    },
  });

  function reset() {
    setListIds([]);
    setDrafts([]);
  }

  async function handleConfirm() {
    setIsSubmitting(true);
    try {
      await onConfirm({ listIds, newLists: drafts });
      guard.close();
    } catch {
      return;
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) guard.requestClose();
      }}
      open={open}
    >
      <DialogContent
        aria-busy={isSubmitting}
        className="sm:max-w-md"
        closeLabel={tCommon("close")}
        onOpenAutoFocus={focusDialogContent}
        ref={contentRef}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description", { count: bookCount })}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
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
        </div>

        <DialogFooter>
          <Button disabled={isSubmitting} onClick={guard.requestClose} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={!canConfirm}
            loading={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>

      <DiscardChangesDialog {...guard.discardDialog} />

      <CreateListDialog
        onConfirm={(draft) => setDrafts((current) => [...current, draft])}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />
    </Dialog>
  );
}
