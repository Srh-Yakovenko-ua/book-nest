"use client";

import type { BookView, LoanContactView, LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { LoanFormValues } from "@/features/loans";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import {
  carriesLoanTerms,
  LOAN_PAGES,
  newLoanValues,
  toLoanPatch,
  toLoanTerms,
  useLoanForm,
  useLoanRejection,
} from "@/features/loans";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { LoanRejection } from "./loan-terms-step";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useCreateLoansBatch } from "../api/use-create-loans-batch";
import { useCreateLoan } from "../api/use-loan";
import { toLoanBatchConflicts } from "../model/loan-batch-error";
import { LoanBooksStep } from "./loan-books-step";
import { LoanTermsStep } from "./loan-terms-step";

export type LoanDialogContext =
  | { book: BookView; kind: "book" }
  | { contact: LoanContactView; kind: "contact" }
  | { kind: "library" };

type LoanDialogProps = {
  context: LoanDialogContext;
  direction: LoanDirection;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

type LoanStartFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  context: LoanDialogContext;
  direction: LoanDirection;
  onSaved: () => void;
  onStepChange: (step: LoanStep) => void;
  step: LoanStep;
};

type LoanStep = "books" | "terms";

export function LoanDialog({ context, direction, onOpenChange, onSuccess, open }: LoanDialogProps) {
  const t = useTranslations("books.details.loan");
  const firstStep: LoanStep = context.kind === "book" ? "terms" : "books";
  const [step, setStep] = useState<LoanStep>(firstStep);
  const [wasOpen, setWasOpen] = useState(open);
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setStep(firstStep);
  }

  function describe(): string {
    if (context.kind === "book") return t(`${direction}.description`);
    if (step === "terms") return t(`batch.${direction}.description`);
    if (context.kind === "library") return t(`bookStep.${direction}.pickDescription`);
    return t(`bookStep.${direction}.multiDescription`, { name: context.contact.name });
  }

  return (
    <FormDialogFrame
      {...frame}
      description={describe()}
      headerStart={
        context.kind === "book" || step === "books" ? null : (
          <button
            className="inline-flex w-fit cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 max-sm:min-h-11"
            disabled={frame.isBusy}
            onClick={() => setStep("books")}
            type="button"
          >
            <UiIcon aria-hidden name="arrow-left" size={16} />
            {t("back")}
          </button>
        )
      }
      size={context.kind === "book" ? "standard" : "wide"}
      title={step === "books" ? t(`bookStep.${direction}.multiTitle`) : t(`${direction}.title`)}
    >
      <LoanStartForm
        context={context}
        direction={direction}
        onCancel={form.onCancel}
        onDraftChange={form.onDraftChange}
        onSaved={() => {
          onSuccess?.();
          form.onDone();
        }}
        onStepChange={setStep}
        step={step}
      />
    </FormDialogFrame>
  );
}

function LoanStartForm({
  context,
  direction,
  onCancel,
  onDraftChange,
  onSaved,
  onStepChange,
  step,
}: LoanStartFormProps) {
  const t = useTranslations("books.details.loan");
  const tForm = useTranslations("common.form");
  const today = todayIsoDay(useProfileTimeZone());
  const fixedContact = context.kind === "contact" ? context.contact : null;
  const createLoan = useCreateLoan();
  const createLoansBatch = useCreateLoansBatch();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync("loanChanged");
  const explainRejection = useLoanRejection();
  const outcome = useSubmissionOutcome();
  const [selected, setSelected] = useState<BookView[]>([]);
  const [rejection, setRejection] = useState<Nullable<LoanRejection>>(null);
  const [isSavedBeforeLaterInput, setSavedBeforeLaterInput] = useState(false);
  const [opening] = useState(() => newLoanValues({ contact: fixedContact, today }));
  const form = useLoanForm({ defaults: opening, isLoanDateRequired: true, today });
  const {
    control,
    formState: { defaultValues },
    getValues,
  } = form;
  const baseline = { ...opening, ...defaultValues };
  const current = { ...opening, ...useWatch({ control }) };

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: selected.length > 0 || toLoanPatch({ baseline, current }) !== null,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function handleRejection({
    books,
    error,
    isMounted,
  }: {
    books: BookView[];
    error: unknown;
    isMounted: boolean;
  }) {
    if (!isMounted) {
      toast.error(t("errors.generic"));
      return;
    }
    const blockedIds = new Set(toLoanBatchConflicts(error).map(({ bookId }) => bookId));
    if (blockedIds.size > 0) {
      setRejection({
        books: books.filter(({ id }) => blockedIds.has(id)),
        message: t("batch.conflictIntro"),
      });
      return;
    }
    const message = explainRejection({ error, form, isContactFixed: fixedContact !== null });
    setRejection(message === null ? null : { books: [], message });
  }

  function startLoan(book: BookView, values: LoanFormValues) {
    const terms = toLoanTerms(values);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => handleRejection({ books: [book], error, isMounted }),
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (!isMounted) {
          linkSavedToast({ toastId: toast.success(tForm("changesSaved")), write: result });
          return;
        }
        if (hasLaterInput) setSavedBeforeLaterInput(true);
        else onSaved();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => {
        const { loanInfo } = await readFreshBook(book.id);
        return (
          loanInfo !== null &&
          LOAN_PAGES[loanInfo.loanType].direction === direction &&
          carriesLoanTerms({ loan: loanInfo, terms })
        );
      },
      write: () =>
        createLoan.mutateAsync({
          id: book.id,
          payload: { ...terms, direction, loanDate: values.loanDate },
        }),
    });
  }

  function startLoans(values: LoanFormValues) {
    void outcome.submit({
      onRejected: ({ error, isMounted }) => handleRejection({ books: selected, error, isMounted }),
      onSaved: ({ isMounted, result }) => {
        const count = result?.createdBookIds.length ?? selected.length;
        linkSavedToast({
          toastId: toast.success(t(`batch.${direction}.success`, { count })),
          write: result,
        });
        if (isMounted) onSaved();
      },
      readInput: () => getValues(),
      refreshVerified: null,
      verify: null,
      write: () =>
        createLoansBatch.mutateAsync({
          ...toLoanTerms(values),
          bookIds: selected.map(({ id }) => id),
          direction,
          loanDate: values.loanDate,
        }),
    });
  }

  function create(values: LoanFormValues) {
    setRejection(null);
    if (context.kind === "book") startLoan(context.book, values);
    else startLoans(values);
  }

  if (step === "books") {
    return (
      <LoanBooksStep
        direction={direction}
        onCancel={onCancel}
        onNext={() => onStepChange("terms")}
        onSelectedChange={(books) => {
          setRejection(null);
          setSelected(books);
        }}
        selected={selected}
      />
    );
  }

  return (
    <LoanTermsStep
      books={context.kind === "book" ? null : selected}
      direction={direction}
      fixedContactName={fixedContact?.name ?? null}
      form={form}
      isSavedBeforeLaterInput={isSavedBeforeLaterInput}
      onCancel={onCancel}
      onSubmit={create}
      openingDay={baseline.loanDate}
      outcome={outcome}
      rejection={rejection}
      today={today}
    />
  );
}
