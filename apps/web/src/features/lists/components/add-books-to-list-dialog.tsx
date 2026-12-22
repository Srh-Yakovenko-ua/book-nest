"use client";

import type { AddBooksToListResult, BookView, CustomListDetail } from "@app/shared";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { AddBooksToListResultSchema, LIST_INPUT_LIMITS } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { findBooksAsRequested } from "@/features/books/api/find-books-as-requested";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookMultiSelectPicker } from "@/features/books/components/book-multi-select-picker";
import {
  BOOK_PICKER_DIALOG_CONTENT,
  BookPickerDialogFrame,
} from "@/features/books/components/book-picker-dialog-frame";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { bulkAsRequested } from "@/features/books/model/bulk-result";
import { useCloseGuard } from "@/hooks/use-close-guard";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { useVisibleViewportStyle } from "@/hooks/use-visible-viewport-style";
import { Link } from "@/i18n/navigation";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
} from "@/lib/recovery-feedback";

import { listKeys } from "../api/list-keys";
import { useAddBooksToList } from "../api/use-list-membership";

type AddBooksFormProps = {
  isPending: boolean;
  listId: string;
  onCancel: () => void;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
  onSelectedChange: Dispatch<SetStateAction<BookView[]>>;
  selected: BookView[];
};

type AddBooksToListDialogProps = {
  listId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AddBooksToListDialog({ listId, onOpenChange, open }: AddBooksToListDialogProps) {
  const tCommon = useTranslations("common");
  const contentRef = useRef<HTMLDivElement>(null);
  const visibleViewportStyle = useVisibleViewportStyle();
  const [selected, setSelected] = useState<BookView[]>([]);
  const [isPending, setIsPending] = useState(false);
  const guard = useCloseGuard({
    focusFallback: () => contentRef.current?.focus(),
    isDirty: selected.length > 0,
    isOpen: open,
    isPending,
    onClose: () => {
      setSelected([]);
      onOpenChange(false);
    },
  });

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) guard.requestClose();
        }}
        open={open}
      >
        <DialogContent
          aria-busy={isPending}
          className={BOOK_PICKER_DIALOG_CONTENT}
          closeLabel={tCommon("close")}
          onOpenAutoFocus={(event) => {
            keepFocusInDialogWhileDisabled(event);
            focusFirstDialogField(event);
          }}
          ref={contentRef}
          style={visibleViewportStyle}
        >
          {open ? (
            <AddBooksForm
              isPending={isPending}
              listId={listId}
              onCancel={guard.requestClose}
              onDone={guard.close}
              onPendingChange={setIsPending}
              onSelectedChange={setSelected}
              selected={selected}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function AddBooksForm({
  isPending,
  listId,
  onCancel,
  onDone,
  onPendingChange,
  onSelectedChange,
  selected,
}: AddBooksFormProps) {
  const t = useTranslations("lists.addBooks");
  const tToast = useTranslations("lists.details.toast");
  const queryClient = useQueryClient();
  const addBooks = useAddBooksToList(listId);
  const { isChecking, notice, submit } = useSubmissionOutcome();
  const isLocked = isPending || isChecking;
  const selectedIds = selected.map(({ id }) => id);
  const latestSelectedIdsRef = useRef(selectedIds);

  useEffect(() => {
    latestSelectedIdsRef.current = selectedIds;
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
    onSelectedChange((current) => current.filter(({ id }) => !listedIds.includes(id)));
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
    if (selected.length === 0 || isLocked) return;
    const session = captureFeedbackSession();
    let hasUnresolved = false;
    onPendingChange(true);
    try {
      await submit({
        onRejected: () => toast.error(tToast("error")),
        onSaved: ({ isMounted, result }) => {
          const written = AddBooksToListResultSchema.safeParse(result);
          if (written.success) announceAdded(written.data);
          else toast.success(t("allListed"));
          hasUnresolved = written.success && written.data.added < selected.length;
          if (!isMounted || hasUnresolved) return;
          const hasLaterPick = latestSelectedIdsRef.current.some((id) => !selectedIds.includes(id));
          if (hasLaterPick) keepUnlisted(selectedIds);
          else onDone();
        },
        readInput: () => latestSelectedIdsRef.current,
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
      onPendingChange(false);
    }
  }

  return (
    <BookPickerDialogFrame
      footer={
        <>
          <Button disabled={isPending} onClick={onCancel} type="button" variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={selected.length === 0 || isLocked}
            loading={isPending}
            onClick={() => void addSelected()}
            type="button"
          >
            {isPending ? t("adding") : t("add", { count: selected.length })}
          </Button>
        </>
      }
      header={
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("subtitle")}</DialogDescription>
        </DialogHeader>
      }
    >
      <fieldset className="min-w-0" disabled={isLocked}>
        <BookMultiSelectPicker
          baseParams={{ notInList: listId }}
          maxSelected={LIST_INPUT_LIMITS.bulkBookIdsMax}
          noOptions={<NoBooksToAdd />}
          onSelectedChange={onSelectedChange}
          selected={selected}
        />
      </fieldset>
      <UnknownOutcomeNotice state={notice} />
    </BookPickerDialogFrame>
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
