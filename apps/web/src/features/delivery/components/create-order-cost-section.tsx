"use client";

import type { Currency, Nullable, OrderFinancialSummary } from "@app/shared";
import type { Dispatch } from "react";

import { useLocale, useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Segmented } from "@/components/ui/segmented";

import type { DraftErrors } from "../model/create-order-issues";

import {
  type CreateBookOrderDraftAction,
  type FinancialMode,
  optionalNumber,
  type OrderDraft,
} from "../model/create-book-order-draft";
import { formatMoney } from "../model/money-format";
import {
  CurrencyField,
  FormSection,
  FreeOrderField,
  MoneyField,
  SummaryRow,
} from "./order-dialog-parts";

export function CreateOrderCostSection({
  currency,
  dispatch,
  errors,
  financialError,
  financialMode,
  financials,
  onFreeChange,
  onModeChange,
  order,
}: {
  currency: Currency;
  dispatch: Dispatch<CreateBookOrderDraftAction>;
  errors: DraftErrors;
  financialError: Nullable<string>;
  financialMode: FinancialMode;
  financials: OrderFinancialSummary;
  onFreeChange: (isFree: boolean) => void;
  onModeChange: (mode: FinancialMode) => void;
  order: OrderDraft;
}) {
  const t = useTranslations("delivery.createOrder");
  const locale = useLocale();
  const manualDeliveryPrice = optionalNumber(order.deliveryPrice);
  const manualDiscount = optionalNumber(order.discount);
  const manualTotalAmount = optionalNumber(order.totalAmount);
  const hasManualSummary =
    manualTotalAmount !== null || manualDeliveryPrice !== null || manualDiscount !== null;
  const remainingItemPricesCount = financials.itemsCount - financials.pricedItemsCount;

  return (
    <FormSection description={t("cost.description")} icon="wallet" title={t("cost.title")}>
      <div className="flex flex-col gap-4">
        <FreeOrderField
          checked={order.isFree}
          hint={t("order.freeHint")}
          label={t("order.free")}
          onChange={onFreeChange}
        />
        {order.isFree ? null : (
          <Segmented
            block
            label={t("cost.modeLabel")}
            onValueChange={(value) => onModeChange(value === "items" ? "items" : "total")}
            options={[
              { label: t("cost.modes.total"), value: "total" },
              { label: t("cost.modes.items"), value: "items" },
            ]}
            value={financialMode}
          />
        )}
        {order.isFree || financialMode !== "items" ? null : financialError === null ? (
          <div
            className="flex items-start gap-2 rounded-md border border-info/30 bg-info-soft/60 px-3 py-2 text-xs text-info"
            role="status"
          >
            <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">
                {financials.isItemBreakdownComplete
                  ? t("cost.itemPricesCompleteTitle")
                  : t("cost.itemPricesProgressTitle", {
                      itemsCount: financials.itemsCount,
                      pricedItemsCount: financials.pricedItemsCount,
                    })}
              </span>
              <span>
                {financials.isItemBreakdownComplete
                  ? t("cost.itemPricesCompleteDescription")
                  : financials.pricedItemsCount === 0
                    ? t("cost.itemPricesEmptyDescription")
                    : t("cost.itemPricesRemainingDescription", {
                        count: remainingItemPricesCount,
                      })}
              </span>
            </span>
          </div>
        ) : (
          <div
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            role="alert"
          >
            <UiIcon aria-hidden className="mt-px shrink-0" name="alert-triangle" size={14} />
            <span className="min-w-0">{financialError}</span>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-12 sm:gap-x-3">
          {!order.isFree && financialMode === "total" ? (
            <div className="flex flex-col gap-2 sm:col-span-9">
              <MoneyField
                error={errors.totalAmount}
                hideSteppers
                id="order-total"
                label={t("order.total")}
                onChange={(value) =>
                  dispatch({ field: "totalAmount", type: "orderFieldChanged", value })
                }
                required
                value={order.totalAmount}
              />
              <p className="text-xs text-muted-foreground">{t("cost.totalHint")}</p>
            </div>
          ) : null}
          <CurrencyField
            className={
              order.isFree
                ? "sm:col-span-4"
                : financialMode === "total"
                  ? "sm:col-span-3"
                  : "sm:col-span-4"
            }
            error={errors.currency}
            id="order-currency"
            label={t("order.currency")}
            onChange={(value) => dispatch({ field: "currency", type: "orderFieldChanged", value })}
            placeholder={t("order.currencyPlaceholder")}
            required
            value={order.currency}
          />
          {!order.isFree && financialMode === "total" ? (
            <p className="-mb-2 text-xs font-medium text-muted-foreground sm:col-span-12">
              {t("cost.breakdownOptional")}
            </p>
          ) : null}
          {order.isFree ? null : (
            <>
              <MoneyField
                className={financialMode === "total" ? "sm:col-span-6" : "sm:col-span-4"}
                error={errors.deliveryPrice}
                id="order-delivery-price"
                label={t("order.deliveryPrice")}
                onChange={(value) =>
                  dispatch({ field: "deliveryPrice", type: "orderFieldChanged", value })
                }
                value={order.deliveryPrice}
              />
              <MoneyField
                className={financialMode === "total" ? "sm:col-span-6" : "sm:col-span-4"}
                error={errors.discount}
                id="order-discount"
                label={t("order.discount")}
                onChange={(value) =>
                  dispatch({ field: "discount", type: "orderFieldChanged", value })
                }
                value={order.discount}
              />
            </>
          )}
        </div>
        {order.isFree ? (
          <p className="rounded-lg bg-secondary/30 px-3 py-2.5 text-sm text-muted-foreground">
            {t("cost.freeSummary")}
          </p>
        ) : null}
        {!order.isFree && financialMode === "total" && hasManualSummary ? (
          <div className="grid gap-1.5 rounded-lg bg-secondary/30 px-3 py-2.5 text-sm">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t("cost.summary")}
            </p>
            {manualTotalAmount === null ? null : (
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold text-ink">{t("cost.paidTotal")}</span>
                <span className="font-heading text-lg font-semibold text-ink tabular-nums">
                  {formatMoney({ amount: manualTotalAmount, currency, locale })}
                </span>
              </div>
            )}
            {manualDeliveryPrice === null ? null : (
              <SummaryRow
                label={t("cost.deliverySummary")}
                value={formatMoney({ amount: manualDeliveryPrice, currency, locale })}
              />
            )}
            {manualDiscount === null ? null : (
              <SummaryRow
                label={t("cost.discountSummary")}
                value={formatMoney({ amount: manualDiscount, currency, locale })}
              />
            )}
          </div>
        ) : null}
        {!order.isFree && financialMode === "items" ? (
          financials.isItemBreakdownComplete ? (
            <div className="grid gap-1.5 rounded-lg bg-secondary/30 px-3 py-2.5 text-sm">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t("cost.summary")}
              </p>
              <SummaryRow
                label={t("order.itemsSubtotal")}
                value={formatMoney({ amount: financials.itemsSubtotal, currency, locale })}
              />
              {manualDeliveryPrice === null ? null : (
                <SummaryRow
                  label={t("cost.deliverySummary")}
                  value={formatMoney({ amount: manualDeliveryPrice, currency, locale })}
                />
              )}
              {manualDiscount === null ? null : (
                <SummaryRow
                  label={t("cost.discountSummary")}
                  value={formatMoney({ amount: manualDiscount, currency, locale })}
                />
              )}
              <div className="mt-1 border-t border-border pt-2">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-semibold text-ink">{t("cost.paidTotal")}</span>
                  <span className="font-heading text-lg font-semibold text-ink tabular-nums">
                    {formatMoney({
                      amount: financials.effectiveTotalAmount ?? 0,
                      currency,
                      locale,
                    })}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-1.5 rounded-lg bg-secondary/30 px-3 py-2.5 text-sm">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t("cost.summary")}
              </p>
              <p className="text-sm text-muted-foreground">{t("cost.summaryPending")}</p>
              <p className="text-xs text-muted-foreground">{t("cost.summaryFormula")}</p>
            </div>
          )
        ) : null}
      </div>
    </FormSection>
  );
}
