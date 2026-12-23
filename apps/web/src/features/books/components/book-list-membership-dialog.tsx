"use client";

import type { BookListMembershipView, BookListsView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Multiselect } from "@/components/ui/multiselect";
import { Skeleton } from "@/components/ui/skeleton";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { focusDialogContent } from "@/lib/dialog-initial-focus";

import type { ListDraft } from "../model/book-organization-fields";
import type { ExistingListChoice } from "./create-list-dialog";

import {
  useBookLists,
  useBookListsSync,
  useReadFreshBookLists,
  useSetBookLists,
} from "../api/use-book-lists";
import {
  BOOK_LIST_IDS_MAX,
  BOOK_NEW_LISTS_MAX,
  draftListValue,
  splitListSelection,
} from "../model/book-organization-fields";
import {
  isMembershipApplied,
  memberListIds,
  membershipAfter,
  membershipChange,
} from "../model/list-membership";
import { BookPickerLoadError } from "./book-picker";
import { CreateListDialog } from "./create-list-dialog";

type BookListMembershipDialogProps = MembershipTarget & {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type MembershipTarget = {
  bookId: string;
  excludeListId?: string;
  onSuccess?: () => void;
};

export function BookListMembershipDialog({
  bookId,
  excludeListId,
  onCloseAutoFocus,
  onOpenChange,
  onSuccess,
  open,
}: BookListMembershipDialogProps) {
  const t = useTranslations("books.library.listDialog");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("membershipDescription")}
      initialFocus={focusDialogContent}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <MembershipContent
        {...form}
        bookId={bookId}
        excludeListId={excludeListId}
        onSuccess={onSuccess}
      />
    </FormDialogFrame>
  );
}

function MembershipContent(props: FormDialogControls & MembershipTarget) {
  const tForm = useTranslations("common.form.errors");
  const query = useBookLists(props.bookId, { enabled: true });

  if (query.data === undefined) {
    return (
      <FormDialogBody>
        {query.isLoadingError ? (
          <BookPickerLoadError message={tForm("load")} onRetry={() => void query.refetch()} />
        ) : (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-9 w-28" />
          </div>
        )}
      </FormDialogBody>
    );
  }

  return (
    <MembershipForm
      {...props}
      lists={query.data.lists}
      refetchError={
        query.isError ? { isRetrying: query.isFetching, onRetry: () => void query.refetch() } : null
      }
    />
  );
}

function MembershipForm({
  bookId,
  excludeListId,
  lists: allLists,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
  refetchError,
}: FormDialogControls &
  MembershipTarget & {
    lists: BookListMembershipView[];
    refetchError: Nullable<RefetchErrorState>;
  }) {
  const t = useTranslations("books.library.listDialog");
  const tForm = useTranslations("common.form");
  const tPicker = useTranslations("common.picker");
  const tToast = useTranslations("books.details.actions.toast");
  const setLists = useSetBookLists(bookId);
  const readFreshBookLists = useReadFreshBookLists();
  const syncBookLists = useBookListsSync(bookId);
  const outcome = useSubmissionOutcome();
  const listFieldId = useId();
  const lists = allLists.filter((list) => list.id !== excludeListId);
  const [baseline, setBaseline] = useState(() => memberListIds(lists));
  const [listIds, setListIds] = useState(baseline);
  const [drafts, setDrafts] = useState<ListDraft[]>([]);
  const [foundLists, setFoundLists] = useState<ExistingListChoice[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const latestSelectionRef = useRef({ drafts, listIds });

  const change = membershipChange({ baseline, current: listIds });
  const isDirty = drafts.length > 0 || change.added.length > 0 || change.removed.length > 0;
  const listIdsLimit = BOOK_LIST_IDS_MAX - (allLists.length === lists.length ? 0 : 1);
  const isAtMax = listIds.length + drafts.length >= listIdsLimit;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  useEffect(() => {
    latestSelectionRef.current = { drafts, listIds };
  });

  function selectExisting(list: ExistingListChoice) {
    setFoundLists((current) => [...current, list]);
    setListIds((current) => (current.includes(list.id) ? current : [...current, list.id]));
  }

  function save() {
    if (!isDirty || outcome.isUnresolved) return;
    setFormError(null);
    setHasUnsavedLaterInput(false);
    let verifiedLists: Nullable<BookListsView> = null;
    void outcome.submit({
      onRejected: ({ isMounted }) => {
        if (isMounted) setFormError(tToast("error"));
        else toast.error(tToast("error"));
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        toast.success(tToast("listsUpdated"));
        if (!isMounted) return;
        if (hasLaterInput) {
          setBaseline(listIds);
          setHasUnsavedLaterInput(true);
          return;
        }
        onSuccess?.();
        onDone();
      },
      readInput: () => latestSelectionRef.current,
      refreshVerified: () => {
        if (verifiedLists !== null) syncBookLists(verifiedLists);
      },
      verify:
        drafts.length > 0
          ? null
          : async () => {
              verifiedLists = await readFreshBookLists(bookId);
              return isMembershipApplied({ change, lists: verifiedLists.lists });
            },
      write: () =>
        setLists.mutateAsync({
          listIds: membershipAfter({ change, lists: allLists }),
          newLists: drafts,
        }),
    });
  }

  return (
    <>
      <FormDialogForm isBusy={outcome.isBusy} onSubmit={save}>
        <FormDialogBody>
          <RefetchErrorBanner message={tForm("errors.refetch")} state={refetchError} />
          <Label htmlFor={listFieldId}>{t("listsLabel")}</Label>
          <Multiselect
            disabled={outcome.isBusy}
            emptyText={t("empty")}
            id={listFieldId}
            limitHint={isAtMax ? tPicker("limitReached", { limit: listIdsLimit }) : undefined}
            onValueChange={(selection) => {
              const next = splitListSelection({ drafts, selection });
              setListIds(next.listIds.slice(0, listIdsLimit));
              setDrafts(next.newLists);
            }}
            options={[
              ...lists.map((list) => ({
                disabled: isAtMax && !listIds.includes(list.id),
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
            selectedOptions={foundLists.map(({ id, name }) => ({ label: name, value: id }))}
            value={[...listIds, ...drafts.map((draft) => draftListValue(draft.name))]}
          />

          <Button
            className="self-start"
            disabled={isAtMax || drafts.length >= BOOK_NEW_LISTS_MAX || outcome.isBusy}
            onClick={() => setCreateOpen(true)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <UiIcon name="plus" size={16} />
            {t("createList")}
          </Button>

          {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
          {hasUnsavedLaterInput ? (
            <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
          ) : null}
          <UnknownOutcomeNotice state={outcome.notice} />
        </FormDialogBody>
        <FormDialogFooter
          hint={isDirty ? undefined : tForm("noChanges")}
          isBusy={outcome.isBusy}
          isSubmitDisabled={!isDirty || outcome.isUnresolved}
          onCancel={onCancel}
          submitLabel={tForm("save")}
        />
      </FormDialogForm>

      <CreateListDialog
        commitsWith="selection"
        drafts={drafts}
        onConfirm={(draft) => setDrafts((current) => [...current, draft])}
        onOpenChange={setCreateOpen}
        onSelectExisting={selectExisting}
        open={createOpen}
      />
    </>
  );
}
