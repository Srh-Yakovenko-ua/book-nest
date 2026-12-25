"use client";

import type { TrashItemView, TrashParentType } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import { SelectableSurface } from "@/components/bulk-selection/selectable-surface";
import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { TrashRowStatus } from "../model/use-trash-restore";

import { TRASH_ENTITY } from "../model/trash-entity";
import { TrashRowFailureNotice } from "./trash-row-failure";

const TRASH_GRID = {
  dates: "grid grid-cols-2 gap-4 md:col-span-4",
  identity: "md:col-span-6",
  row: "flex flex-col gap-3 md:grid md:grid-cols-12 md:items-center md:gap-4",
} as const;

export const TRASH_RESTORE_SELECTOR = "[data-trash-restore]";

type TrashRowProps = {
  isSelecting: boolean;
  item: TrashItemView;
  onRemovedWhileFocused: () => void;
  onRestore: () => void;
  onShowParent: (type: TrashParentType) => void;
  status: TrashRowStatus;
};

export function TrashRow({
  isSelecting,
  item,
  onRemovedWhileFocused,
  onRestore,
  onShowParent,
  status,
}: TrashRowProps) {
  const t = useTranslations("trash");
  const tBulk = useTranslations("books.library.bulk");
  const tPending = useTranslations("common.pending");
  const locale = useLocale();
  const rowRef = useRefocusWhenRemoved<HTMLLIElement>(onRemovedWhileFocused);
  const typeLabel = t(`types.${item.entityType}`);
  const name = item.title ?? typeLabel;
  const isBook = item.entityType === "book";
  const isPending = status.kind === "pending";

  return (
    <li
      className="rounded-xl border border-border bg-card md:rounded-none md:border-0 md:bg-transparent md:p-0.5"
      ref={rowRef}
    >
      <SelectableSurface
        className={cn("p-4 md:px-3.5 md:py-2.5", isSelecting && !isBook && "md:pl-16.5")}
        id={item.id}
        isSelectable={isBook}
        label={tBulk("selectBook", { title: name })}
        layout="leading"
      >
        <div className="flex flex-col gap-3">
          <div className={TRASH_GRID.row}>
            <div className={cn("flex min-w-0 items-center gap-3", TRASH_GRID.identity)}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <UiIcon aria-hidden name={TRASH_ENTITY[item.entityType].icon} size={18} />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.context === null
                    ? typeLabel
                    : t("meta", { context: item.context, type: typeLabel })}
                </p>
              </div>
            </div>

            <dl
              className={cn("border-t border-border pt-3 md:border-t-0 md:pt-0", TRASH_GRID.dates)}
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground md:sr-only">
                  {t("columns.deletedAt")}
                </dt>
                <dd className="text-sm text-foreground tabular-nums">
                  {formatDate(item.deletedAt, locale)}
                </dd>
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground md:sr-only">{t("columns.purgeAt")}</dt>
                <dd className="text-sm text-foreground tabular-nums">
                  {formatDate(item.purgeAt, locale)}
                </dd>
              </div>
            </dl>

            <div className="md:col-span-2 md:flex md:justify-end">
              <Button
                aria-busy={isPending || undefined}
                aria-disabled={isPending || undefined}
                aria-label={isPending ? t("restoringItem", { name }) : t("restoreItem", { name })}
                className="w-full aria-busy:cursor-progress aria-busy:opacity-70 md:w-auto"
                data-trash-restore=""
                onClick={() => {
                  if (!isPending) onRestore();
                }}
                size="card"
                variant="outline"
              >
                {isPending ? <Spinner /> : <UiIcon aria-hidden name="refresh" size={16} />}
                {isPending ? tPending("restoring") : t("restore")}
              </Button>
            </div>
          </div>

          {status.kind === "failed" ? (
            <TrashRowFailureNotice
              failure={status.failure}
              onShowParent={onShowParent}
              parent={item.parent}
            />
          ) : null}
        </div>
      </SelectableSurface>
    </li>
  );
}

export function TrashRowsHeader({ isSelecting }: { isSelecting: boolean }) {
  const t = useTranslations("trash.columns");

  return (
    <div
      aria-hidden
      className={cn(
        TRASH_GRID.row,
        "hidden border-b border-border bg-muted/40 px-4 py-2.5 text-xs font-medium text-muted-foreground md:grid",
        isSelecting && "md:pl-17",
      )}
    >
      <span className={TRASH_GRID.identity}>{t("name")}</span>
      <span className={TRASH_GRID.dates}>
        <span>{t("deletedAt")}</span>
        <span>{t("purgeAt")}</span>
      </span>
    </div>
  );
}
