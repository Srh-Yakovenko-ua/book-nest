"use client";

import type { AddBooksToListResult, BookView, CustomListDetail, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { AddBooksToListResultSchema, LIST_INPUT_LIMITS } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { Button } from "@/components/ui/button";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { findBooksAsRequested } from "@/features/books/api/find-books-as-requested";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookMultiSelectPicker } from "@/features/books/components/book-multi-select-picker";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { bulkAsRequested } from "@/features/books/model/bulk-result";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { Link } from "@/i18n/navigation";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
} from "@/lib/recovery-feedback";

import { listKeys } from "../api/list-keys";
import { useListCacheInvalidation } from "../api/use-list-cache";
import { useAddBooksToList } from "../api/use-list-membership";

type AddBooksToListDialogProps = {
  listId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AddBooksToListDialog({ listId, onOpenChange, open }: AddBooksToListDialogProps) {
  const t = useTranslations("lists.addBooks");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame {...frame} description={t("subtitle")} size="wide" title={t("title")}>
      <AddBooksForm {...form} listId={listId} />
    </FormDialogFrame>
  );
}

function AddBooksForm({
  listId,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { listId: string }) {
  const t = useTranslations("lists.addBooks");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("lists.details.toast");
  const queryClient = useQueryClient();
  const addBooks = useAddBooksToList(listId);
  const cache = useListCacheInvalidation(listId);
  const { isBusy, isUnresolved, notice, submit } = useSubmissionOutcome();
  const [selected, setSelected] = useState<BookView[]>([]);
  const [isReconciling, setIsReconciling] = useState(false);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterPick, setHasUnsavedLaterPick] = useState(false);
  const isLocked = isReconciling || isBusy;
  const isSubmitBlocked = selected.length === 0 || isUnresolved;
  const selectedIds = selected.map(({ id }) => id);
  const latestSelectedIdsRef = useRef(selectedIds);

  useEffect(() => {
    latestSelectedIdsRef.current = selectedIds;
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: selected.length > 0,
    isPending: isLocked,
    isUnresolved,
  });

  function readListedIds(): Promise<string[]> {
    return findBooksAsRequested({
      bookIds: selectedIds,
      booksOf: (page: CustomListDetail) => page.books.items,
      isAsRequested: bulkAsRequested.listed({ listIds: [listId], newLists: [] }),
      queryClient,
      queryKey: listKeys.detail(listId),
    });
  }

  function keepUnlisted(listedIds: readonly string[]) {
    setSelected((current) => current.filter(({ id }) => !listedIds.includes(id)));
  }

  function announceAdded(result: AddBooksToListResult) {
    const requested = selected.length;
    const { added } = result;
    if (added === 0) {
      toast.info(t("unchanged"));
      return;
    }
    const toastId =
      added < requested
        ? toast.info(t("partial", { added, notAdded: requested - added }))
        : toast.success(t("toast", { count: added }));
    linkSavedToast({ toastId, write: result });
  }

  async function addSelected() {
    if (isSubmitBlocked || isLocked) return;
    const session = captureFeedbackSession();
    let hasUnresolved = false;
    setFormError(null);
    setHasUnsavedLaterPick(false);
    setIsReconciling(true);
    try {
      await submit({
        onRejected: ({ isMounted }) => {
          if (isMounted) setFormError(tToast("error"));
          else toast.error(tToast("error"));
        },
        onSaved: ({ isMounted, result }) => {
          const written = AddBooksToListResultSchema.safeParse(result);
          if (written.success) announceAdded(written.data);
          else toast.success(t("allListed"));
          hasUnresolved = written.success && written.data.added < selected.length;
          if (!isMounted || hasUnresolved) return;
          const hasLaterPick = latestSelectedIdsRef.current.some((id) => !selectedIds.includes(id));
          if (!hasLaterPick) {
            onDone();
            return;
          }
          keepUnlisted(selectedIds);
          setHasUnsavedLaterPick(true);
        },
        readInput: () => latestSelectedIdsRef.current,
        refreshVerified: cache.booksChanged,
        verify: async () => {
          const listedIds = await readListedIds();
          if (listedIds.length === selected.length) return true;
          keepUnlisted(listedIds);
          return false;
        },
        write: () => addBooks.mutateAsync({ bookIds: selectedIds }),
      });
      if (!hasUnresolved) return;
      const listedIds = await readListedIds().catch(() => []);
      if (isFeedbackSessionCurrent(session)) keepUnlisted(listedIds);
    } finally {
      setIsReconciling(false);
    }
  }

  return (
    <FormDialogForm isBusy={isLocked} onSubmit={() => void addSelected()}>
      <FormDialogBody
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            event.preventDefault();
          }
        }}
      >
        <BookMultiSelectPicker
          baseParams={{ notInList: listId }}
          maxSelected={LIST_INPUT_LIMITS.bulkBookIdsMax}
          noOptions={<NoBooksToAdd />}
          onSelectedChange={setSelected}
          selected={selected}
        />
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterPick ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isLocked}
        isSubmitDisabled={isSubmitBlocked}
        onCancel={onCancel}
        submitLabel={t("add", { count: selected.length })}
      />
    </FormDialogForm>
  );
}

function NoBooksToAdd(): ReactNode {
  const t = useTranslations("lists.addBooks");
  const tBooks = useTranslations("books");
  const library = useLibraryPresence();

  if (library.kind !== "ready") return tBooks("singlePicker.empty");
  if (library.total > 0) return t("allLinked");
  return (
    <>
      <span>{t("noBooks")}</span>
      <Button asChild size="sm" variant="secondary">
        <Link href={BOOK_CREATE_PATH}>{tBooks("firstBook.cta")}</Link>
      </Button>
    </>
  );
}
