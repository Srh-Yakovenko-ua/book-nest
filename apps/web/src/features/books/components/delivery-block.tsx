"use client";

import type { BookView, Currency, DeliveryView, Nullable, ShipmentStatus } from "@app/shared";

import { isBefore, parseISO } from "date-fns";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useProfileTimeZone } from "@/features/settings";
import { deliveryStatuses } from "@/lib/book-status";
import { formatDate } from "@/lib/format";
import { isHttpsUrl } from "@/lib/is-https-url";
import { instantToIsoDay, todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useDeliveryHistory, useReceiveDelivery } from "../api/use-delivery";
import { useUnreadBookSave } from "../api/use-unread-book-save";
import { toDeliveryErrorKey } from "../model/delivery-error";
import { CancelDeliveryDialog } from "./cancel-delivery-dialog";
import { DeliveryDialog } from "./delivery-dialog";

type DeliveryBlockProps = {
  book: BookView;
};

export function DeliveryBlock({ book }: DeliveryBlockProps) {
  const t = useTranslations("books.details.delivery");
  const receiveDelivery = useReceiveDelivery();

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [edited, setEdited] = useState(book.delivery.active);
  const [cancelOpen, setCancelOpen] = useState(false);

  const { active, latest, totalCount } = book.delivery;
  const ownershipOwnsOrderCommand = book.ownershipStatus === "in_transit";
  const visible = active !== null || totalCount > 0 || ownershipOwnsOrderCommand;
  if (!visible) return null;

  function onReceive(deliveryId: string) {
    receiveDelivery.mutate(
      { deliveryId, id: book.id },
      {
        onError: (error) => {
          const errorKey = toDeliveryErrorKey(error);
          toast.error(errorKey === "generic" ? t("toast.error") : t(`errors.${errorKey}`));
        },
        onSuccess: (updated) =>
          linkSavedToast({ toastId: toast.success(t("toast.received")), write: updated }),
      },
    );
  }

  return (
    <>
      <Card className="gap-4 shadow-detail-block">
        <CardHeader>
          <CardTitle asChild>
            <h2>{t("title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {active !== null ? (
            <ActiveDelivery
              delivery={active}
              onCancel={() => setCancelOpen(true)}
              onEdit={() => {
                setEdited(active);
                setEditOpen(true);
              }}
              onReceive={() => onReceive(active.id)}
              receivePending={receiveDelivery.isPending}
            />
          ) : totalCount > 0 && latest !== null ? (
            <HistoryPreview bookId={book.id} latest={latest} totalCount={totalCount} />
          ) : (
            <RepairState onAdd={ownershipOwnsOrderCommand ? null : () => setCreateOpen(true)} />
          )}
        </CardContent>
      </Card>

      <DeliveryDialog book={book} mode="create" onOpenChange={setCreateOpen} open={createOpen} />
      {edited === null ? null : (
        <DeliveryDialog
          book={book}
          delivery={edited}
          mode="edit"
          onOpenChange={setEditOpen}
          open={editOpen}
        />
      )}
      {active === null ? null : (
        <CancelDeliveryDialog
          bookId={book.id}
          bookTitle={book.title}
          deliveryId={active.id}
          onOpenChange={setCancelOpen}
          open={cancelOpen}
        />
      )}
    </>
  );
}

function ActiveDelivery({
  delivery,
  onCancel,
  onEdit,
  onReceive,
  receivePending,
}: {
  delivery: DeliveryView;
  onCancel: () => void;
  onEdit: () => void;
  onReceive: () => void;
  receivePending: boolean;
}) {
  const t = useTranslations("books.details.delivery");
  const today = todayIsoDay(useProfileTimeZone());

  const delayed =
    delivery.expectedDeliveryDate !== null &&
    isBefore(parseISO(delivery.expectedDeliveryDate), parseISO(today));
  const noExpectedDate = delivery.expectedDeliveryDate === null;

  return (
    <>
      <div className="flex flex-col gap-2">
        <DeliveryStatusBadge status={delivery.status} />
        {delayed ? (
          <p className="text-sm font-medium text-destructive">{t("hints.delayed")}</p>
        ) : noExpectedDate ? (
          <p className="text-sm text-muted-foreground">{t("hints.noDate")}</p>
        ) : null}
      </div>

      <DeliveryDetails delivery={delivery} />

      <div className="flex flex-col gap-2 max-sm:gap-y-3">
        <Button className="w-full" onClick={onEdit} size="card" variant="secondary">
          <UiIcon name="edit" size={16} />
          {t("actions.edit")}
        </Button>
        <Button
          className="w-full"
          disabled={receivePending}
          loading={receivePending}
          onClick={onReceive}
          size="card"
        >
          <UiIcon name="check-circle" size={16} />
          {t("actions.receive")}
        </Button>
        <Button className="w-full" onClick={onCancel} size="card" variant="ghost">
          <UiIcon name="x-circle" size={16} />
          {t("actions.cancel")}
        </Button>
      </div>
    </>
  );
}

function DeliveryDetails({ delivery }: { delivery: DeliveryView }) {
  const t = useTranslations("books.details.delivery.fields");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  const priceText = formatPrice(delivery.price, delivery.currency, locale);

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/40 p-3.5">
      <dl className="flex flex-col gap-2">
        {delivery.storeName === null ? null : (
          <InfoRow label={t("store")} value={delivery.storeName} />
        )}
        {delivery.orderDate === null ? null : (
          <InfoRow label={t("orderDate")} value={formatDate(delivery.orderDate, locale)} />
        )}
        {delivery.expectedDeliveryDate === null ? null : (
          <InfoRow
            label={t("expectedDeliveryDate")}
            value={formatDate(delivery.expectedDeliveryDate, locale)}
          />
        )}
        {delivery.orderNumber === null ? null : (
          <InfoRow label={t("orderNumber")} value={delivery.orderNumber} />
        )}
        {delivery.deliveryService === null ? null : (
          <InfoRow label={t("deliveryService")} value={delivery.deliveryService} />
        )}
        {delivery.trackingNumber === null ? null : (
          <InfoRow label={t("trackingNumber")} value={delivery.trackingNumber} />
        )}
        {delivery.trackingUrl === null ? null : (
          <div className="flex flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{t("trackingUrl")}</dt>
            <dd>
              {isHttpsUrl(delivery.trackingUrl) ? (
                <a
                  className="inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm text-primary underline underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  href={delivery.trackingUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <UiIcon className="shrink-0" name="external" size={14} />
                  <span className="truncate">{delivery.trackingUrl}</span>
                  <span className="sr-only">{tCommon("opensInNewTab")}</span>
                </a>
              ) : (
                <span className="text-sm break-all text-foreground-soft">
                  {delivery.trackingUrl}
                </span>
              )}
            </dd>
          </div>
        )}
        {priceText === null ? null : <InfoRow label={t("price")} value={priceText} />}
        {delivery.note === null ? null : <InfoRow label={t("note")} value={delivery.note} />}
      </dl>
    </div>
  );
}

function DeliveryStatusBadge({ status }: { status: ShipmentStatus }) {
  const tStatus = useTranslations("books.deliveryStatus.labels");
  const base = deliveryStatuses.find((entry) => entry.value === status);
  if (base === undefined) return null;
  return <StatusBadge entry={{ ...base, label: tStatus(status) }} />;
}

function formatPrice(
  price: null | number,
  currency: Currency | null,
  locale: string,
): null | string {
  if (price === null) return null;
  const amount = new Intl.NumberFormat(locale).format(price);
  return currency === null ? amount : `${amount} ${currency}`;
}

function HistoryPreview({
  bookId,
  latest,
  totalCount,
}: {
  bookId: string;
  latest: DeliveryView;
  totalCount: number;
}) {
  const t = useTranslations("books.details.delivery");
  const tContentState = useTranslations("common.contentState");
  const locale = useLocale();
  const timeZone = useProfileTimeZone();
  const [expanded, setExpanded] = useState(false);
  const history = useDeliveryHistory(bookId, expanded);
  const hasUnreadSave = useUnreadBookSave({ bookId, read: history });

  const previewDate = terminalDay({ delivery: latest, timeZone }) ?? latest.orderDate;
  const previewLabel =
    latest.receivedAt !== null
      ? t("fields.receivedAt")
      : latest.cancelledAt !== null
        ? t("fields.cancelledAt")
        : t("fields.orderDate");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-md border border-border bg-secondary/40 p-3.5">
        <DeliveryStatusBadge status={latest.status} />
        <dl className="flex flex-col gap-2">
          {latest.storeName === null ? null : (
            <InfoRow label={t("fields.store")} value={latest.storeName} />
          )}
          {previewDate === null ? null : (
            <InfoRow label={previewLabel} value={formatDate(previewDate, locale)} />
          )}
        </dl>
      </div>

      <p className="text-sm text-muted-foreground">{t("history.count", { count: totalCount })}</p>

      <Button
        aria-expanded={expanded}
        className="w-full"
        onClick={() => setExpanded((value) => !value)}
        size="sm"
        variant="ghost"
      >
        {expanded ? t("history.hide") : t("history.show")}
      </Button>

      {expanded ? (
        history.data === undefined ? (
          <SummaryError
            description={tContentState("errorDescription")}
            state={history.isError ? { onRetry: () => void history.refetch() } : null}
            title={t("history.error")}
          >
            <p className="text-sm text-muted-foreground">{t("history.loading")}</p>
          </SummaryError>
        ) : (
          <>
            <RefetchErrorBanner
              className="py-1.5"
              state={
                history.isRefetchError
                  ? {
                      hasUnreadSave,
                      isRetrying: history.isRefetching,
                      onRetry: () => void history.refetch(),
                    }
                  : null
              }
            />
            <ul className="flex flex-col gap-3">
              {history.data.map((entry) => (
                <HistoryRow entry={entry} key={entry.id} locale={locale} timeZone={timeZone} />
              ))}
            </ul>
          </>
        )
      ) : null}
    </div>
  );
}

function HistoryRow({
  entry,
  locale,
  timeZone,
}: {
  entry: DeliveryView;
  locale: string;
  timeZone: string;
}) {
  const terminal = terminalDay({ delivery: entry, timeZone });

  return (
    <li className="flex flex-col gap-1.5 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <DeliveryStatusBadge status={entry.status} />
      {entry.storeName === null ? null : (
        <span className="text-sm text-foreground-soft">{entry.storeName}</span>
      )}
      {entry.orderDate === null ? null : (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDate(entry.orderDate, locale)}
          {terminal === null ? "" : ` → ${formatDate(terminal, locale)}`}
        </span>
      )}
    </li>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm break-words text-foreground-soft">{value}</dd>
    </div>
  );
}

function RepairState({ onAdd }: { onAdd: Nullable<() => void> }) {
  const t = useTranslations("books.details.delivery");

  if (onAdd === null) {
    return <p className="text-sm leading-relaxed text-muted-foreground">{t("repair.text")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{t("repair.addHint")}</p>
      <Button className="w-full" onClick={onAdd} size="card">
        <UiIcon name="plus" size={16} />
        {t("repair.add")}
      </Button>
    </div>
  );
}

function terminalDay({
  delivery,
  timeZone,
}: {
  delivery: DeliveryView;
  timeZone: string;
}): Nullable<string> {
  const instant = delivery.receivedAt ?? delivery.cancelledAt;
  return instant === null ? null : instantToIsoDay({ instant, timeZone });
}
