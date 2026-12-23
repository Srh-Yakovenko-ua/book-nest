"use client";

import type { Nullable, WishlistBookView } from "@app/shared";
import type { ReactNode } from "react";

import { STORE_LINK_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import {
  MarkBoughtForm,
  useMarkOwned,
  useReadFreshBook,
  useRemoveFromWishlist,
} from "@/features/books";
import { useBookMutationSync } from "@/features/books/api/use-book-mutation-sync";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { isApiErrorCode } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { OrderDeliveryForm } from "./order-delivery-form";

const STATUS_OPTIONS = ["bought", "ordered", "received", "dropped"] as const;

type BranchProps = FormDialogControls & {
  book: WishlistBookView;
  renderFields: RenderFields;
};

type DirectStatusOption = Extract<StatusOption, "dropped" | "received">;

type RenderFields = (fields: ReactNode) => ReactNode;

type StatusOption = (typeof STATUS_OPTIONS)[number];

type WishlistStatusDialogProps = {
  book: WishlistBookView;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function WishlistStatusDialog({ book, onOpenChange, open }: WishlistStatusDialogProps) {
  const t = useTranslations("booksToBuy.statusDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      initialFocus={focusFirstOption}
      size="standard"
      title={t("title")}
    >
      <WishlistStatusContent {...dialog.form} book={book} />
    </FormDialogFrame>
  );
}

function DirectStatusForm({
  book,
  onCancel,
  onDone,
  onDraftChange,
  option,
  renderFields,
}: BranchProps & { option: DirectStatusOption }) {
  const t = useTranslations("booksToBuy");
  const tConfirm = useTranslations("books.details.ownership.buyConfirm");
  const markOwned = useMarkOwned();
  const removeFromWishlist = useRemoveFromWishlist();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const isReceived = option === "received";

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: false,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function explainRejection(error: unknown): string {
    if (isReceived) return t("markOwnedError");
    return isApiErrorCode(error, STORE_LINK_ERROR_CODES.NOT_IN_WISHLIST)
      ? t("removeFromList.notInWishlist")
      : t("removeFromList.error");
  }

  function save() {
    if (outcome.isUnresolved) return;
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(explainRejection(error));
      },
      onSaved: ({ isMounted, result }) => {
        const message = isReceived ? t("markOwnedSuccess") : t("removeFromList.success");
        linkSavedToast({ toastId: toast.success(message), write: result });
        if (isMounted) onDone();
      },
      refreshVerified: () => syncBook(book),
      verify: async () => {
        const { ownershipStatus } = await readFreshBook(book.id);
        return isReceived ? ownershipStatus === "owned" : ownershipStatus !== "want_to_buy";
      },
      write: () => (isReceived ? markOwned : removeFromWishlist).mutateAsync(book.id),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={save}>
      <FormDialogBody>
        {renderFields(null)}
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={tConfirm("submit")}
      />
    </FormDialogForm>
  );
}

function focusFirstOption(event: Event) {
  event.preventDefault();
  if (!(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.querySelector<HTMLElement>('[data-slot="radio-group-item"]')?.focus();
}

function StatusBranch({ option, ...branch }: BranchProps & { option: StatusOption }) {
  const t = useTranslations("booksToBuy");
  const { book } = branch;

  switch (option) {
    case "bought":
      return (
        <MarkBoughtForm
          {...branch}
          bestOffer={book.bestOffer}
          onSuccess={(updated) =>
            linkSavedToast({ toastId: toast.success(t("markBoughtSuccess")), write: updated })
          }
          storeLinks={book.storeLinks}
        />
      );
    case "dropped":
    case "received":
      return <DirectStatusForm {...branch} key={option} option={option} />;
    case "ordered":
      return (
        <OrderDeliveryForm {...branch} bestOffer={book.bestOffer} storeLinks={book.storeLinks} />
      );
    default:
      return assertNever(option);
  }
}

function statusOptionId(option: StatusOption): string {
  return `wishlist-status-${option}`;
}

function toStatusOption(value: string, fallback: StatusOption): StatusOption {
  return STATUS_OPTIONS.find((option) => option === value) ?? fallback;
}

function WishlistStatusContent({
  book: currentBook,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { book: WishlistBookView }) {
  const t = useTranslations("booksToBuy.statusDialog");
  const tBranch = useTranslations("common.form.branch");
  const [book] = useState(currentBook);
  const [option, setOption] = useState<StatusOption>("bought");
  const [requestedOption, setRequestedOption] = useState<Nullable<StatusOption>>(null);
  const [hasBranchDraft, setHasBranchDraft] = useState(false);
  const focusedOptionRef = useRef(option);

  useEffect(() => {
    if (focusedOptionRef.current === option) return;
    focusedOptionRef.current = option;
    document.getElementById(statusOptionId(option))?.focus();
  }, [option]);

  function requestOption(next: StatusOption) {
    if (hasBranchDraft) setRequestedOption(next);
    else setOption(next);
  }

  const renderFields: RenderFields = (fields) => (
    <RadioGroup
      aria-label={t("title")}
      className="gap-3"
      onValueChange={(next) => requestOption(toStatusOption(next, option))}
      value={option}
    >
      {STATUS_OPTIONS.map((entry) => (
        <div
          className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 transition-colors hover:border-accent-border"
          key={entry}
        >
          <label className="flex cursor-pointer items-center gap-3" htmlFor={statusOptionId(entry)}>
            <RadioGroupItem
              aria-describedby={`${statusOptionId(entry)}-caption`}
              id={statusOptionId(entry)}
              value={entry}
            />
            <span className="min-w-0 text-sm font-medium text-foreground">
              {t(`${entry}.label`)}
            </span>
          </label>
          <p className="pl-7 text-xs text-muted-foreground" id={`${statusOptionId(entry)}-caption`}>
            {t(`${entry}.caption`)}
          </p>
          {option === entry ? <div className="pt-2">{fields}</div> : null}
        </div>
      ))}
    </RadioGroup>
  );

  return (
    <>
      <StatusBranch
        book={book}
        onCancel={onCancel}
        onDone={onDone}
        onDraftChange={(draft) => {
          setHasBranchDraft(draft.isDirty || draft.isUnresolved === true);
          onDraftChange(draft);
        }}
        option={option}
        renderFields={renderFields}
      />
      <DiscardChangesDialog
        cancelLabel={tBranch("cancel")}
        confirmLabel={tBranch("confirm")}
        description={tBranch("option.description")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(statusOptionId(option))?.focus();
        }}
        onConfirm={() => {
          if (requestedOption !== null) setOption(requestedOption);
        }}
        onOpenChange={(open) => {
          if (!open) setRequestedOption(null);
        }}
        open={requestedOption !== null}
        title={tBranch("option.title")}
      />
    </>
  );
}
