"use client";

import type { BookView, LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";

import { LOAN_CANDIDATE_OWNERSHIP } from "../model/loan-candidate-books";
import { BookMultiSelectPicker } from "./book-multi-select-picker";
import { BookPickerDialogFrame } from "./book-picker-dialog-frame";

type LoanBooksStepProps = {
  direction: LoanDirection;
  onCancel: () => void;
  onNext: () => void;
  onSelectedChange: (books: BookView[]) => void;
  personName: Nullable<string>;
  selected: BookView[];
};

export function LoanBooksStep({
  direction,
  onCancel,
  onNext,
  onSelectedChange,
  personName,
  selected,
}: LoanBooksStepProps) {
  const t = useTranslations("books.details.loan.bookStep");
  const tActions = useTranslations("books.actions");

  return (
    <BookPickerDialogFrame
      footer={
        <>
          <Button onClick={onCancel} type="button" variant="secondary">
            {tActions("cancel")}
          </Button>
          <Button disabled={selected.length === 0} onClick={onNext} type="button">
            {t("next")}
            <UiIcon name="arrow-right" size={16} />
          </Button>
        </>
      }
      header={
        <DialogHeader>
          <DialogTitle>{t(`${direction}.multiTitle`)}</DialogTitle>
          <DialogDescription>
            {personName === null
              ? t(`${direction}.pickDescription`)
              : t(`${direction}.multiDescription`, { name: personName })}
          </DialogDescription>
        </DialogHeader>
      }
    >
      <BookMultiSelectPicker
        allowSelectLoaded={false}
        baseParams={{ owner: [...LOAN_CANDIDATE_OWNERSHIP[direction]] }}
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
    </BookPickerDialogFrame>
  );
}
