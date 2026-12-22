"use client";

import type { BookListMembershipView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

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
import { Multiselect } from "@/components/ui/multiselect";
import { Skeleton } from "@/components/ui/skeleton";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { ListDraft } from "../model/book-organization-fields";

import { useBookLists, useSetBookLists } from "../api/use-book-lists";
import {
  BOOK_LIST_IDS_MAX,
  BOOK_NEW_LISTS_MAX,
  draftListValue,
  splitListSelection,
} from "../model/book-organization-fields";
import { CreateListDialog } from "./create-list-dialog";

type BookListMembershipDialogProps = {
  bookId: string;
  excludeListId?: string;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

type BookListMembershipFormProps = {
  initialListIds: string[];
  isSaving: boolean;
  lists: BookListMembershipView[];
  onClose: () => void;
  onSave: (input: MembershipInput) => void;
  retainedListIds: string[];
};

type MembershipInput = { listIds: string[]; newLists: ListDraft[] };

export function BookListMembershipDialog({
  bookId,
  excludeListId,
  onCloseAutoFocus,
  onOpenChange,
  onSuccess,
  open,
}: BookListMembershipDialogProps) {
  const t = useTranslations("books.library.listDialog");
  const tToast = useTranslations("books.details.actions.toast");
  const { data } = useBookLists(bookId, { enabled: open });
  const setLists = useSetBookLists(bookId);
  const saving = useRef(false);
  const isSaving = setLists.isPending;
  const allLists = data?.lists ?? [];
  const lists = allLists.filter((list) => list.id !== excludeListId);
  const memberIds = lists.filter((list) => list.isMember).map((list) => list.id);
  const retainedListIds = allLists
    .filter((list) => list.id === excludeListId && list.isMember)
    .map((list) => list.id);

  function close() {
    if (saving.current) return;
    onOpenChange(false);
  }

  function save(input: MembershipInput) {
    if (saving.current) return;
    saving.current = true;
    const scope = captureSession();
    void setLists.mutateAsync(input).then(
      () => {
        saving.current = false;
        toast.success(tToast("listsUpdated"));
        onSuccess?.();
        onOpenChange(false);
      },
      () => {
        saving.current = false;
        if (isCurrentSession(scope)) toast.error(tToast("error"));
      },
    );
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
      open={open}
    >
      <DialogContent
        aria-busy={isSaving}
        className="sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={focusDialogContent}
        showCloseButton={!isSaving}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("membershipDescription")}</DialogDescription>
        </DialogHeader>

        {data === undefined ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-[2.875rem] w-full" />
            <Skeleton className="h-9 w-28" />
          </div>
        ) : (
          <BookListMembershipForm
            initialListIds={memberIds}
            isSaving={isSaving}
            key={memberIds.join(",")}
            lists={lists}
            onClose={close}
            onSave={save}
            retainedListIds={retainedListIds}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BookListMembershipForm({
  initialListIds,
  isSaving,
  lists,
  onClose,
  onSave,
  retainedListIds,
}: BookListMembershipFormProps) {
  const t = useTranslations("books.library.listDialog");
  const tCommon = useTranslations("common.picker");
  const listFieldId = useId();
  const [listIds, setListIds] = useState(initialListIds);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const listIdsLimit = BOOK_LIST_IDS_MAX - retainedListIds.length;
  const atMax = listIds.length + drafts.length >= listIdsLimit;
  const atDraftsMax = drafts.length >= BOOK_NEW_LISTS_MAX;
  const initialIdSet = new Set(initialListIds);
  const hasChanges =
    drafts.length > 0 ||
    listIds.length !== initialIdSet.size ||
    listIds.some((id) => !initialIdSet.has(id));

  function handleConfirm() {
    if (!hasChanges) return;
    onSave({ listIds: [...retainedListIds, ...listIds], newLists: drafts });
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <Label htmlFor={listFieldId}>{t("listsLabel")}</Label>
        <Multiselect
          disabled={isSaving}
          emptyText={t("empty")}
          id={listFieldId}
          limitHint={atMax ? tCommon("limitReached", { limit: listIdsLimit }) : undefined}
          onValueChange={(next) => {
            const result = splitListSelection({ drafts, selection: next });
            setListIds(result.listIds.slice(0, listIdsLimit));
            setDrafts(result.newLists);
          }}
          options={[
            ...lists.map((list) => ({
              disabled: atMax && !listIds.includes(list.id),
              label: list.name,
              value: list.id,
            })),
            ...drafts.map((draft) => ({
              label: draft.name,
              value: draftListValue(draft.name),
            })),
          ]}
          placeholder={t("placeholder")}
          searchPlaceholder={t("search")}
          value={[...listIds, ...drafts.map((draft) => draftListValue(draft.name))]}
        />

        <Button
          className="self-start"
          disabled={atMax || atDraftsMax || isSaving}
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
        <Button disabled={isSaving} onClick={onClose} variant="secondary">
          {t("cancel")}
        </Button>
        <Button disabled={!hasChanges} loading={isSaving} onClick={handleConfirm}>
          {t("save")}
        </Button>
      </DialogFooter>

      <CreateListDialog
        onConfirm={(draft) => setDrafts((current) => [...current, draft])}
        onOpenChange={setCreateOpen}
        open={createOpen}
      />
    </>
  );
}
