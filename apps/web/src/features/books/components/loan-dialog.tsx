"use client";

import type {
  BookView,
  CreateLoanInput,
  CreateLoansBatchInput,
  LoanContactView,
  LoanDirection,
  Nullable,
} from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { isAfter, isBefore, parseISO } from "date-fns";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, type UseFormReturn, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { LoanContactSelection } from "@/features/loans";

import { BookThumb } from "@/components/book-thumb";
import { DateField } from "@/components/date-field";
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
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CreateLoanContactStep, LoanContactPicker, toLoanErrorKey } from "@/features/loans";
import { useProfileTimeZone } from "@/features/settings";
import {
  CLEAN_CLOSE_GUARD_DRAFT,
  type CloseGuardDraft,
  useCloseGuard,
} from "@/hooks/use-close-guard";
import { useVisibleViewportStyle } from "@/hooks/use-visible-viewport-style";
import { assertNever } from "@/lib/assert-never";
import { focusFirstDialogField } from "@/lib/dialog-initial-focus";
import { emptyToNull } from "@/lib/empty-to-null";
import { ISO_DAY, todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useCreateLoansBatch } from "../api/use-create-loans-batch";
import { useCreateLoan } from "../api/use-loan";
import { toLoanBatchConflicts } from "../model/loan-batch-error";
import { BOOK_PICKER_DIALOG_CONTENT } from "./book-picker-dialog-frame";
import { LoanBooksStep } from "./loan-books-step";

const NOTE_MAX = 300;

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

type LoanFormTarget =
  | { book: BookView; kind: "book" }
  | { books: BookView[]; contact: LoanContactView; kind: "contactBooks"; onBack: () => void }
  | { books: BookView[]; kind: "libraryBooks"; onBack: () => void };

type LoanMessages = {
  contactRequired: string;
  dateInvalid: string;
  loanDateFuture: string;
  noteMax: string;
  reminderNeedsDate: string;
  returnBeforeLoan: string;
};

type LoanStep = "books" | "create-contact" | "form";

type LoanValues = {
  expectedReturnDate: string;
  loanContactId: string;
  loanContactName: string;
  loanDate: string;
  note: string;
  remindToReturn: boolean;
};

export function LoanDialog({ context, direction, onOpenChange, onSuccess, open }: LoanDialogProps) {
  const [draft, setDraft] = useState<CloseGuardDraft>(CLEAN_CLOSE_GUARD_DRAFT);
  const contentRef = useRef<HTMLDivElement>(null);
  const visibleViewportStyle = useVisibleViewportStyle();
  const guard = useCloseGuard({
    focusFallback: () => contentRef.current?.focus(),
    isDirty: draft.isDirty,
    isOpen: open,
    isPending: draft.isPending,
    onClose: () => onOpenChange(false),
  });

  const tCommon = useTranslations("common");

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) guard.requestClose();
        }}
        open={open}
      >
        <DialogContent
          className={context.kind === "book" ? "sm:max-w-md" : BOOK_PICKER_DIALOG_CONTENT}
          closeLabel={tCommon("close")}
          onOpenAutoFocus={focusFirstDialogField}
          ref={contentRef}
          style={context.kind === "book" ? undefined : visibleViewportStyle}
        >
          {open ? (
            <LoanDialogBody
              context={context}
              direction={direction}
              onCancel={guard.requestClose}
              onDone={() => {
                onSuccess?.();
                onOpenChange(false);
              }}
              onDraftChange={setDraft}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog {...guard.discardDialog} />
    </>
  );
}

function buildBatchPayload(
  direction: LoanDirection,
  books: BookView[],
  values: LoanValues,
): CreateLoansBatchInput {
  const payload: CreateLoansBatchInput = {
    bookIds: books.map((book) => book.id),
    direction,
    loanContactId: values.loanContactId,
    loanDate: values.loanDate,
  };
  const note = emptyToNull(values.note);

  if (values.expectedReturnDate.length > 0) payload.expectedReturnDate = values.expectedReturnDate;
  if (note !== null) payload.note = note;
  if (values.remindToReturn) payload.remindToReturn = true;

  return payload;
}

function buildPayload(direction: LoanDirection, values: LoanValues): CreateLoanInput {
  const payload: CreateLoanInput = {
    direction,
    loanContactId: values.loanContactId,
    loanDate: values.loanDate,
  };
  const note = emptyToNull(values.note);

  if (values.expectedReturnDate.length > 0) payload.expectedReturnDate = values.expectedReturnDate;
  if (note !== null) payload.note = note;
  if (values.remindToReturn) payload.remindToReturn = true;

  return payload;
}

function buildSchema({ messages, today }: { messages: LoanMessages; today: string }) {
  return z
    .object({
      expectedReturnDate: z
        .string()
        .refine((value) => value.length === 0 || ISO_DAY.pattern.test(value), messages.dateInvalid),
      loanContactId: z.string().min(1, messages.contactRequired),
      loanContactName: z.string(),
      loanDate: z
        .string()
        .refine((value) => ISO_DAY.pattern.test(value), messages.dateInvalid)
        .refine(
          (value) => value.length === 0 || !isAfter(parseISO(value), parseISO(today)),
          messages.loanDateFuture,
        ),
      note: z.string().max(NOTE_MAX, messages.noteMax),
      remindToReturn: z.boolean(),
    })
    .refine(
      (value) =>
        value.expectedReturnDate.length === 0 ||
        !isBefore(
          parseISO(value.expectedReturnDate),
          parseISO(value.loanDate.length > 0 ? value.loanDate : today),
        ),
      { message: messages.returnBeforeLoan, path: ["expectedReturnDate"] },
    )
    .refine((value) => !value.remindToReturn || value.expectedReturnDate.length > 0, {
      message: messages.reminderNeedsDate,
      path: ["expectedReturnDate"],
    });
}

function LoanDialogBody({
  context,
  direction,
  onCancel,
  onDone,
  onDraftChange,
}: {
  context: LoanDialogContext;
  direction: LoanDirection;
  onCancel: () => void;
  onDone: () => void;
  onDraftChange: (draft: CloseGuardDraft) => void;
}) {
  const tErrors = useTranslations("books.details.loan.errors");
  const tContact = useTranslations("loans.contactPicker");
  const fixedContact = context.kind === "contact" ? context.contact : null;
  const [selected, setSelected] = useState<BookView[]>([]);
  const [createName, setCreateName] = useState("");
  const [step, setStep] = useState<LoanStep>(context.kind === "book" ? "form" : "books");
  const today = todayIsoDay(useProfileTimeZone());
  const createLoan = useCreateLoan();
  const createLoansBatch = useCreateLoansBatch();

  const form = useForm<LoanValues>({
    defaultValues: {
      expectedReturnDate: "",
      loanContactId: fixedContact?.id ?? "",
      loanContactName: fixedContact?.name ?? "",
      loanDate: today,
      note: "",
      remindToReturn: false,
    },
    mode: "onTouched",
    resolver: zodResolver(
      buildSchema({
        messages: {
          contactRequired: tContact("required"),
          dateInvalid: tErrors("dateInvalid"),
          loanDateFuture: tErrors("loanDateFuture"),
          noteMax: tErrors("noteMax", { max: NOTE_MAX }),
          reminderNeedsDate: tErrors("reminderNeedsDate"),
          returnBeforeLoan: tErrors("returnBeforeLoan"),
        },
        today,
      }),
    ),
  });

  const isDirty = form.formState.isDirty || selected.length > 0;
  const isPending = createLoan.isPending || createLoansBatch.isPending;

  useEffect(() => {
    onDraftChange({ isDirty, isPending });
  }, [isDirty, isPending, onDraftChange]);

  function toLoanFormTarget(): LoanFormTarget {
    switch (context.kind) {
      case "book":
        return { book: context.book, kind: "book" };
      case "contact":
        return {
          books: selected,
          contact: context.contact,
          kind: "contactBooks",
          onBack: () => setStep("books"),
        };
      case "library":
        return { books: selected, kind: "libraryBooks", onBack: () => setStep("books") };
      default:
        return assertNever(context);
    }
  }

  if (step === "create-contact") {
    return (
      <CreateLoanContactStep
        initialName={createName}
        onBack={() => setStep("form")}
        onCancel={onCancel}
        onResolved={({ contact }) => {
          form.setValue("loanContactId", contact.id, { shouldDirty: true, shouldValidate: true });
          form.setValue("loanContactName", contact.name);
          setStep("form");
        }}
      />
    );
  }

  if (context.kind !== "book" && (step === "books" || selected.length === 0)) {
    return (
      <LoanBooksStep
        direction={direction}
        onCancel={onCancel}
        onNext={() => setStep("form")}
        onSelectedChange={setSelected}
        personName={fixedContact?.name ?? null}
        selected={selected}
      />
    );
  }

  return (
    <LoanForm
      createLoan={createLoan}
      createLoansBatch={createLoansBatch}
      direction={direction}
      form={form}
      onCancel={onCancel}
      onDone={onDone}
      onRequestCreate={(name) => {
        setCreateName(name);
        setStep("create-contact");
      }}
      target={toLoanFormTarget()}
      today={today}
    />
  );
}

function LoanForm({
  createLoan,
  createLoansBatch,
  direction,
  form,
  onCancel,
  onDone,
  onRequestCreate,
  target,
  today,
}: {
  createLoan: ReturnType<typeof useCreateLoan>;
  createLoansBatch: ReturnType<typeof useCreateLoansBatch>;
  direction: LoanDirection;
  form: UseFormReturn<LoanValues>;
  onCancel: () => void;
  onDone: () => void;
  onRequestCreate: (name: string) => void;
  target: LoanFormTarget;
  today: string;
}) {
  const t = useTranslations("books.details.loan");
  const tErrors = useTranslations("books.details.loan.errors");
  const tActions = useTranslations("books.actions");
  const tBatch = useTranslations("books.details.loan.batch");
  const [serverError, setServerError] = useState<null | string>(null);
  const [blockedBooks, setBlockedBooks] = useState<BookView[]>([]);

  const variant = direction === "lent" ? "lent" : "borrowed";
  const isPending = createLoan.isPending || createLoansBatch.isPending;

  const {
    control,
    formState: { errors },
    getFieldState,
    getValues,
    handleSubmit,
    resetField,
    setValue,
  } = form;

  useEffect(() => {
    if (getFieldState("loanDate").isDirty || getValues("loanDate") === today) return;
    resetField("loanDate", { defaultValue: today });
  }, [getFieldState, getValues, resetField, today]);

  const loanContactId = useWatch({ control, name: "loanContactId" });
  const loanContactName = useWatch({ control, name: "loanContactName" });
  const contactSelection: LoanContactSelection | null =
    loanContactId.length > 0
      ? { contactId: loanContactId, kind: "picked", name: loanContactName }
      : null;

  function handleContactChange(selection: LoanContactSelection | null) {
    setValue("loanContactId", selection?.kind === "picked" ? selection.contactId : "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("loanContactName", selection?.name ?? "");
  }

  function handleError(error: unknown, books: BookView[]) {
    const conflicts = toLoanBatchConflicts(error);
    const blockedIds = new Set(conflicts.map((conflict) => conflict.bookId));
    setBlockedBooks(books.filter((entry) => blockedIds.has(entry.id)));
    setServerError(conflicts.length > 0 ? tBatch("conflictIntro") : tErrors(toLoanErrorKey(error)));
  }

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    setBlockedBooks([]);

    if (target.kind === "book") {
      createLoan.mutate(
        { id: target.book.id, payload: buildPayload(direction, values) },
        {
          onError: (error) => handleError(error, [target.book]),
          onSuccess: onDone,
        },
      );
      return;
    }

    createLoansBatch.mutate(buildBatchPayload(direction, target.books, values), {
      onError: (error) => handleError(error, target.books),
      onSuccess: (result) => {
        linkSavedToast({
          toastId: toast.success(
            tBatch(`${variant}.success`, { count: result.createdBookIds.length }),
          ),
          write: result,
        });
        onDone();
      },
    });
  });

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        {target.kind === "book" ? null : (
          <button
            className="inline-flex w-fit cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={target.onBack}
            type="button"
          >
            <UiIcon aria-hidden name="arrow-left" size={16} />
            {t("back")}
          </button>
        )}
        <DialogTitle>{t(`${variant}.title`)}</DialogTitle>
        <DialogDescription>
          {target.kind === "book" ? t(`${variant}.description`) : tBatch(`${variant}.description`)}
        </DialogDescription>
      </DialogHeader>

      {target.kind === "book" ? null : (
        <SelectedLoanBooks
          books={target.books}
          contactName={target.kind === "contactBooks" ? target.contact.name : null}
          personLabel={t(`${variant}.personName`)}
        />
      )}

      {target.kind === "contactBooks" ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="loan-contact-picker">{t(`${variant}.personName`)}</Label>
          <LoanContactPicker
            describedBy={errors.loanContactId ? "loan-contact-picker-error" : undefined}
            direction={direction}
            id="loan-contact-picker"
            invalid={errors.loanContactId !== undefined}
            label={t(`${variant}.personName`)}
            onChange={handleContactChange}
            onRequestCreate={onRequestCreate}
            placeholder={t(`${variant}.personNamePlaceholder`)}
            value={contactSelection}
          />
          <FieldError error={errors.loanContactId} id="loan-contact-picker-error" />
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="loan-date">{t(`${variant}.loanDate`)}</Label>
          <Controller
            control={control}
            name="loanDate"
            render={({ field }) => (
              <DateField
                ariaLabel={t(`${variant}.loanDate`)}
                describedBy={errors.loanDate ? "loan-date-error" : undefined}
                id="loan-date"
                invalid={errors.loanDate !== undefined}
                onChange={(next) => field.onChange(next ?? "")}
                placeholder={t("fields.datePlaceholder")}
                required
                today={today}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.loanDate} id="loan-date-error" />
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="loan-return-date">{t("fields.returnDate")}</Label>
          <Controller
            control={control}
            name="expectedReturnDate"
            render={({ field }) => (
              <DateField
                allowFuture
                ariaLabel={t("fields.returnDate")}
                describedBy={errors.expectedReturnDate ? "loan-return-date-error" : undefined}
                id="loan-return-date"
                invalid={errors.expectedReturnDate !== undefined}
                onChange={(next) => field.onChange(next ?? "")}
                placeholder={t("fields.datePlaceholder")}
                today={today}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.expectedReturnDate} id="loan-return-date-error" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="loan-note">{t("fields.note")}</Label>
        <Controller
          control={control}
          name="note"
          render={({ field }) => (
            <>
              <Textarea
                aria-describedby={
                  errors.note ? "loan-note-error loan-note-counter" : "loan-note-counter"
                }
                aria-invalid={errors.note !== undefined}
                id="loan-note"
                maxLength={NOTE_MAX}
                onChange={field.onChange}
                placeholder={t("fields.notePlaceholder")}
                value={field.value}
              />
              <div className="flex items-center justify-between gap-2">
                <FieldError error={errors.note} id="loan-note-error" />
                <span
                  className="ml-auto text-xs text-muted-foreground tabular-nums"
                  id="loan-note-counter"
                >
                  {field.value.length}/{NOTE_MAX}
                </span>
              </div>
            </>
          )}
        />
      </div>

      <Controller
        control={control}
        name="remindToReturn"
        render={({ field }) => (
          <label
            className="flex cursor-pointer items-center justify-between gap-3"
            htmlFor="loan-remind"
          >
            <span className="text-sm text-foreground">{t("fields.remindToReturn")}</span>
            <Switch checked={field.value} id="loan-remind" onCheckedChange={field.onChange} />
          </label>
        )}
      />

      {serverError === null ? null : (
        <div
          className="flex flex-col gap-1.5 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          <p>{serverError}</p>
          {blockedBooks.length === 0 ? null : (
            <ul className="list-inside list-disc">
              {blockedBooks.map((entry) => (
                <li className="truncate" key={entry.id}>
                  {entry.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <DialogFooter>
        <Button onClick={onCancel} type="button" variant="secondary">
          {tActions("cancel")}
        </Button>
        <Button disabled={isPending} loading={isPending} type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SelectedLoanBooks({
  books,
  contactName,
  personLabel,
}: {
  books: BookView[];
  contactName: Nullable<string>;
  personLabel: string;
}) {
  const tBatch = useTranslations("books.details.loan.batch");

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
      {contactName === null ? null : (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{personLabel}</span>
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground">
            <UiIcon aria-hidden className="shrink-0 text-muted-foreground" name="user" size={16} />
            <span className="truncate">{contactName}</span>
          </span>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {tBatch("appliesTo", { count: books.length })}
      </p>
      <ul className="flex flex-wrap gap-2">
        {books.map((entry) => (
          <li
            className="flex max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-background px-2 py-1.5"
            key={entry.id}
          >
            <BookThumb book={entry} />
            <span className="truncate text-xs font-medium text-ink">{entry.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
