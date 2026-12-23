"use client";

import type { Nullable, QuoteView } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { BookSelectOption } from "@/features/books/model/book-select-option";
import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogFrame } from "@/components/form-dialog-frame";
import {
  UnknownOutcomeNotice,
  type UnknownOutcomeState,
} from "@/components/unknown-outcome-notice";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { isPatchSaved } from "@/lib/is-patch-saved";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { QuoteFormValues } from "../model/quote-form";
import type { QuoteSubmissionOutcome } from "../model/quote-submission";

import { quoteChangeEffects } from "../api/quote-change-effects";
import { readFreshQuote } from "../api/read-fresh-quote";
import { useCreateQuote, useUpdateQuote } from "../api/use-quote-mutations";
import { quoteDraftOf, quoteFormDefaults, quoteFormPatch } from "../model/quote-form";
import { quoteResubmission } from "../model/quote-submission";
import { useQuoteForm } from "../model/use-quote-form";
import { useQuoteRejection } from "../model/use-quote-rejection";
import { useQuoteSubmission } from "../model/use-quote-submission";
import { QuoteForm } from "./quote-form";

type QuoteDialogProps = (
  | { book: BookSelectOption; mode: "create" }
  | { book: BookSelectOption; mode: "edit"; quote: QuoteView }
  | { mode: "createWithBookPicker" }
) & {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function QuoteDialog(props: QuoteDialogProps) {
  const { onCloseAutoFocus, onOpenChange, open } = props;
  const t = useTranslations("quotes.dialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });
  const isEdit = props.mode === "edit";

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? t("editDescription") : t("addDescription")}
      headerStart={
        <Image
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-2 right-16 hidden h-12 w-auto select-none sm:block"
          height={64}
          src="/illustrations/leaf-2.png"
          unoptimized
          width={96}
        />
      }
      isDescriptionHidden
      onCloseAutoFocus={onCloseAutoFocus}
      size="reading"
      title={isEdit ? t("editTitle") : t("addTitle")}
    >
      {props.mode === "edit" ? (
        <EditQuoteForm {...dialog.form} book={props.book} quote={props.quote} />
      ) : (
        <CreateQuoteForm
          {...dialog.form}
          book={props.mode === "createWithBookPicker" ? null : props.book}
        />
      )}
    </FormDialogFrame>
  );
}

function CreateQuoteForm({
  book,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { book: Nullable<BookSelectOption> }) {
  const t = useTranslations("quotes.dialog");
  const tContentState = useTranslations("common.contentState");
  const createQuote = useCreateQuote();
  const explainRejection = useQuoteRejection();
  const [fixedBook] = useState(book);
  const [baseline] = useState(() => quoteFormDefaults({ book }));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const quoteForm = useQuoteForm(baseline);
  const { control, getValues, handleSubmit } = quoteForm.form;
  const creation = useQuoteSubmission({
    createQuote,
    onCreated: onDone,
    onRejected: (error) => setFormError(explainRejection({ error, form: quoteForm.form })),
    readDraft: () => quoteDraftOf(getValues()),
  });
  const draft = useWatch({ compute: quoteDraftOf, control });
  const resubmission =
    draft === null ? "new" : quoteResubmission({ draft, outcome: creation.outcome });

  function create(values: QuoteFormValues) {
    const submitted = quoteDraftOf(values);
    if (submitted === null) return;
    setFormError(null);
    void creation.submit(submitted);
  }

  return (
    <QuoteForm
      baseline={baseline}
      fixedBook={fixedBook}
      isSubmitDisabled={resubmission === "blocked"}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={(event) => void handleSubmit(create)(event)}
      outcome={{
        isBusy: createQuote.isPending,
        isUnresolved: creation.outcome !== null,
      }}
      quoteForm={quoteForm}
      submitLabel={resubmission === "replay" ? tContentState("tryAgain") : t("addSubmit")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      <UnknownOutcomeNotice
        state={creationNotice({ onCheck: creation.recheck, outcome: creation.outcome })}
      />
    </QuoteForm>
  );
}

function creationNotice({
  onCheck,
  outcome,
}: {
  onCheck: () => void;
  outcome: Nullable<QuoteSubmissionOutcome>;
}): Nullable<UnknownOutcomeState> {
  if (outcome === null) return null;
  if (outcome.kind !== "unresolved") return { kind: outcome.kind };
  return { hasCheckFailed: outcome.hasCheckFailed, kind: outcome.kind, onCheck };
}

function EditQuoteForm({
  book,
  onCancel,
  onDone,
  onDraftChange,
  quote,
}: FormDialogControls & { book: BookSelectOption; quote: QuoteView }) {
  const t = useTranslations("quotes.dialog");
  const tForm = useTranslations("common.form");
  const queryClient = useQueryClient();
  const updateQuote = useUpdateQuote();
  const outcome = useSubmissionOutcome();
  const explainRejection = useQuoteRejection();
  const [fixedBook] = useState(book);
  const [baseline, setBaseline] = useState(() => quoteFormDefaults({ book, quote }));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [isLaterInputLeft, setLaterInputLeft] = useState(false);
  const quoteForm = useQuoteForm(baseline);
  const { getValues, handleSubmit } = quoteForm.form;

  function save(values: QuoteFormValues) {
    if (outcome.isUnresolved) return;
    const patch = quoteFormPatch({ baseline, current: values });
    if (patch === null) return;
    const { bookId, id: quoteId } = quote;
    setFormError(null);
    setLaterInputLeft(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection({ error, form: quoteForm.form }));
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(t("editSuccess")), write: result });
        if (!isMounted) return;
        if (hasLaterInput) {
          setBaseline(values);
          setLaterInputLeft(true);
          return;
        }
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () =>
        quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "updated" }),
      verify: async () => {
        const fresh = await readFreshQuote({ bookId, quoteId });
        return fresh !== null && isPatchSaved({ patch, record: fresh });
      },
      write: () => updateQuote.mutateAsync({ bookId, input: patch, quoteId }),
    });
  }

  return (
    <QuoteForm
      baseline={baseline}
      fixedBook={fixedBook}
      hint={quoteForm.isChanged ? undefined : tForm("noChanges")}
      isSubmitDisabled={!quoteForm.isChanged || outcome.isUnresolved}
      onCancel={onCancel}
      onDraftChange={onDraftChange}
      onSubmit={(event) => void handleSubmit(save)(event)}
      outcome={outcome}
      quoteForm={quoteForm}
      submitLabel={tForm("save")}
    >
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      {isLaterInputLeft ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
      <UnknownOutcomeNotice state={outcome.notice} />
    </QuoteForm>
  );
}
