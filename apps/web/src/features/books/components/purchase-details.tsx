"use client";

import type { Currency, Nullable, PurchaseInfoView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import { formatDate } from "@/lib/format";

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm break-words text-foreground-soft">{value}</dd>
    </div>
  );
}

export function PurchaseDetails({ heading, info }: { heading: string; info: PurchaseInfoView }) {
  const t = useTranslations("books.details.ownership.purchase");
  const locale = useLocale();

  const priceText = formatPrice({ currency: info.currency, locale, price: info.expectedPrice });
  const hasContent = info.purchasedAt !== null || info.storeName !== null || priceText !== null;
  if (!hasContent) return null;

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
      <p className="text-sm font-medium text-foreground">{heading}</p>
      <dl className="flex flex-col gap-2">
        {info.purchasedAt === null ? null : (
          <InfoRow label={t("purchasedAt")} value={formatDate(info.purchasedAt, locale)} />
        )}
        {info.storeName === null ? null : <InfoRow label={t("store")} value={info.storeName} />}
        {priceText === null ? null : <InfoRow label={t("price")} value={priceText} />}
      </dl>
    </div>
  );
}

function formatPrice({
  currency,
  locale,
  price,
}: {
  currency: Nullable<Currency>;
  locale: string;
  price: Nullable<number>;
}): Nullable<string> {
  if (price === null) return null;
  const amount = new Intl.NumberFormat(locale).format(price);
  return currency === null ? amount : `${amount} ${currency}`;
}
