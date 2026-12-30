"use client";

import type { BookView, LoanInfoView, Nullable } from "@app/shared";

import { isBefore, parseISO } from "date-fns";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { BookStoreLinksBlock } from "@/features/books-to-buy";
import { useProfileTimeZone } from "@/features/settings";
import { ownershipStatuses } from "@/lib/book-status";
import { formatDate } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";
import { cn } from "@/lib/utils";

import type { OwnershipFormCommand } from "../model/book-ownership-action";

import { useOwnershipDirectCommand } from "../hooks/use-ownership-direct-command";
import { OwnershipCommandForm } from "./ownership-command-form";
import { OwnershipCommandList } from "./ownership-command-list";
import { InfoRow, PurchaseDetails } from "./purchase-details";

type OwnershipBlockProps = {
  book: BookView;
};

export function OwnershipBlock({ book }: OwnershipBlockProps) {
  const t = useTranslations("books.details.ownership");
  const tOptions = useTranslations("books.ownershipStatus.options");

  const direct = useOwnershipDirectCommand();
  const [form, setForm] = useState<Nullable<OwnershipFormCommand>>(null);

  const ownershipBase = ownershipStatuses.find((entry) => entry.value === book.ownershipStatus);

  return (
    <>
      <Card className="gap-4 shadow-detail-block">
        <CardHeader>
          <CardTitle asChild>
            <h2>{t("title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-muted-foreground">{t("statusLabel")}</span>
            {ownershipBase === undefined ? null : (
              <StatusBadge entry={{ ...ownershipBase, label: tOptions(book.ownershipStatus) }} />
            )}
          </div>

          {book.purchaseInfo !== null && book.ownershipStatus === "owned" ? (
            <PurchaseDetails heading={t("purchase.acquisition")} info={book.purchaseInfo} />
          ) : null}
          <BookStoreLinksBlock book={book} />
          {book.loanInfo === null ? null : <LoanInfoBlock book={book} info={book.loanInfo} />}

          <OwnershipCommandList book={book} direct={direct} onOpenForm={setForm} />
        </CardContent>
      </Card>

      {form === null ? null : (
        <OwnershipCommandForm book={book} command={form} onClose={() => setForm(null)} />
      )}
    </>
  );
}

function LoanInfoBlock({ book, info }: { book: BookView; info: LoanInfoView }) {
  const t = useTranslations("books.details.loan.info");
  const locale = useLocale();
  const today = todayIsoDay(useProfileTimeZone());

  const lent = book.ownershipStatus === "lent_to_someone";
  const overdue =
    info.expectedReturnDate !== null &&
    isBefore(parseISO(info.expectedReturnDate), parseISO(today));

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
      <p className="text-sm font-medium text-foreground">{t("title")}</p>
      <dl className="flex flex-col gap-2">
        <InfoRow label={lent ? t("lentTo") : t("borrowedFrom")} value={info.personName} />
        {info.loanDate === null ? null : (
          <InfoRow label={t("loanDate")} value={formatDate(info.loanDate, locale)} />
        )}
        {info.expectedReturnDate === null ? null : (
          <div className="flex items-baseline justify-between gap-4">
            <dt className="shrink-0 text-xs text-muted-foreground">{t("returnDate")}</dt>
            <dd
              className={cn(
                "min-w-0 text-right text-sm tabular-nums",
                overdue ? "font-medium text-destructive" : "text-foreground-soft",
              )}
            >
              {formatDate(info.expectedReturnDate, locale)}
              {overdue ? ` · ${t("overdue")}` : ""}
            </dd>
          </div>
        )}
        {info.contact === null ? null : <InfoRow label={t("contact")} value={info.contact} />}
        {info.note === null ? null : <InfoRow label={t("note")} value={info.note} />}
      </dl>
      {info.remindToReturn ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <UiIcon className="shrink-0" name="bell" size={13} />
          {t("reminderOn")}
        </p>
      ) : null}
    </div>
  );
}
