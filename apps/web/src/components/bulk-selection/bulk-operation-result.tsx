"use client";

import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { focusDialogContent } from "@/lib/dialog-initial-focus";
import { cn } from "@/lib/utils";

import type { BulkItemResult, BulkOutcome } from "./operation-model";
import type { SelectionItemView } from "./selection-item";
import type { BulkOperation } from "./use-bulk-operation";

import { countOutcomes, NAMED_OUTCOMES, retryableIds } from "./operation-model";
import { SelectionItem } from "./selection-item";

const COUNT_ROWS = [
  { className: "text-success", outcome: "changed" },
  { className: "text-foreground", outcome: "already" },
  { className: "text-warning", outcome: "skipped" },
  { className: "text-muted-foreground", outcome: "unavailable" },
  { className: "text-error", outcome: "failed" },
  { className: "text-warning", outcome: "unknown" },
] as const satisfies readonly { className: string; outcome: BulkOutcome }[];

type BulkOperationResultProps = {
  itemOf: (id: string) => SelectionItemView;
  operation: BulkOperation;
  reasonOf: (item: BulkItemResult) => string | undefined;
};

export function BulkOperationReport({ itemOf, operation, reasonOf }: BulkOperationResultProps) {
  const t = useTranslations("common.bulkSelection.result");
  const { review: state } = operation;

  if (state === null) return null;

  const counts = countOutcomes(state.items);

  return (
    <div className="flex flex-col gap-4">
      <dl aria-live="polite" className="flex flex-col gap-2 rounded-lg bg-secondary/50 p-3 text-sm">
        {COUNT_ROWS.map(({ className, outcome }) =>
          counts[outcome] === 0 ? null : (
            <div className={cn("flex justify-between gap-3", className)} key={outcome}>
              <dt>{t(`label.${outcome}`)}</dt>
              <dd className="font-medium tabular-nums">{counts[outcome]}</dd>
            </div>
          ),
        )}
      </dl>
      {counts.unknown > 0 ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
          <UiIcon aria-hidden className="mt-0.5 shrink-0" name="alert-triangle" size={16} />
          <span>
            {state.isChecking ? t("checking") : t("noBlindRetry")} {t("clearUnknown")}
          </span>
        </p>
      ) : null}
      {NAMED_OUTCOMES.map((outcome) => {
        const items = state.items.filter((item) => item.outcome === outcome);
        if (items.length === 0) return null;
        return (
          <section className="flex flex-col gap-1" key={outcome}>
            <h3 className="font-sans text-sm font-medium text-ink">
              {t(outcome, { count: items.length })}
            </h3>
            {outcome === "skipped" && items.some((item) => reasonOf(item) === undefined) ? (
              <p className="text-sm text-muted-foreground">{t("ineligibleHint")}</p>
            ) : null}
            <ul>
              {items.map((item) => (
                <SelectionItem item={withReason(itemOf(item.id), reasonOf(item))} key={item.id} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function BulkOperationResultDialog(props: BulkOperationResultProps) {
  const { operation } = props;
  const t = useTranslations("common.bulkSelection.result");
  const tCommon = useTranslations("common");
  const { review: state, setIsReviewOpen } = operation;

  if (state === null) return null;

  const counts = countOutcomes(state.items);
  const retryCount = retryableIds(state.items).length;

  return (
    <FormDialogFrame
      description={state.request.title}
      initialFocus={focusDialogContent}
      onRequestClose={() => setIsReviewOpen(false)}
      open
      size="standard"
      title={t("title")}
    >
      <FormDialogBody>
        <BulkOperationReport {...props} />
      </FormDialogBody>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-6">
        <Button className="min-h-11" onClick={() => setIsReviewOpen(false)} variant="secondary">
          {tCommon("close")}
        </Button>
        {counts.unknown > 0 ? (
          <Button
            className="min-h-11"
            loading={state.isChecking}
            onClick={() => void operation.check()}
          >
            {t("check")}
          </Button>
        ) : null}
        {counts.unknown === 0 && retryCount > 0 ? (
          <Button className="min-h-11" onClick={operation.retry}>
            {t("retry", { count: retryCount })}
          </Button>
        ) : null}
      </div>
    </FormDialogFrame>
  );
}

function withReason(item: SelectionItemView, reason: string | undefined): SelectionItemView {
  return item.kind === "ready" && reason !== undefined ? { ...item, subtitle: reason } : item;
}
