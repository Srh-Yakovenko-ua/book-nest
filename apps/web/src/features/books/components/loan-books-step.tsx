"use client";

import type { BookView, LoanDirection } from "@app/shared";

import { LOAN_BATCH_MAX } from "@app/shared";
import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { LOAN_CANDIDATE_OWNERSHIP } from "../model/loan-candidate-books";
import { BookMultiSelectPicker } from "./book-multi-select-picker";

type LoanBooksStepProps = {
  direction: LoanDirection;
  onCancel: () => void;
  onNext: () => void;
  onSelectedChange: (books: BookView[]) => void;
  selected: BookView[];
};

export function LoanBooksStep({
  direction,
  onCancel,
  onNext,
  onSelectedChange,
  selected,
}: LoanBooksStepProps) {
  const t = useTranslations("books.details.loan.bookStep");

  return (
    <FormDialogForm onSubmit={onNext}>
      <FormDialogBody
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            event.preventDefault();
          }
        }}
      >
        <BookMultiSelectPicker
          allowSelectLoaded={false}
          baseParams={{ owner: [...LOAN_CANDIDATE_OWNERSHIP[direction]] }}
          maxSelected={LOAN_BATCH_MAX}
          noOptions={
            <>
              <span className="font-medium text-ink">{t(`${direction}.emptyTitle`)}</span>
              <span className="text-xs">{t(`${direction}.emptyHint`)}</span>
              <Button asChild size="sm" variant="secondary">
                <Link href="/books/new" onClick={onCancel}>
                  <UiIcon name="plus" size={16} />
                  {t("createBook")}
                </Link>
              </Button>
            </>
          }
          onSelectedChange={onSelectedChange}
          selected={selected}
        />
      </FormDialogBody>
      <FormDialogFooter
        isSubmitDisabled={selected.length === 0}
        onCancel={onCancel}
        submitLabel={t("next")}
      />
    </FormDialogForm>
  );
}
