"use client";

import type { Nullable } from "@app/shared";
import type { MouseEvent } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";

import type { RelationshipCreateSubmitInactive } from "../model/use-relationship-create-submit-gate";

type RelationshipCreateFooterProps = {
  inactive: Nullable<RelationshipCreateSubmitInactive>;
  isBookBlocked: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
};

export function RelationshipCreateFooter({
  inactive,
  isBookBlocked,
  isSubmitting,
  onCancel,
}: RelationshipCreateFooterProps) {
  const t = useTranslations("relationships.editor.actions");
  const incompleteHintId = useId();

  return (
    <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-border px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
      <Button className="max-sm:min-h-11" onClick={onCancel} type="button" variant="secondary">
        {t("cancel")}
      </Button>
      <Button
        aria-describedby={toDescriptionId({ inactive, incompleteHintId })}
        aria-disabled={inactive === null ? undefined : true}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:min-h-11"
        disabled={isBookBlocked || isSubmitting}
        loading={isSubmitting}
        onClick={ignoreRepeatedClick}
        type="submit"
      >
        {t("create")}
      </Button>
      {inactive?.kind === "incomplete" ? (
        <span className="sr-only" id={incompleteHintId}>
          {t("incompleteHint")}
        </span>
      ) : null}
    </div>
  );
}

function ignoreRepeatedClick(event: MouseEvent<HTMLButtonElement>) {
  if (event.detail > 1) event.preventDefault();
}

function toDescriptionId({
  inactive,
  incompleteHintId,
}: {
  inactive: Nullable<RelationshipCreateSubmitInactive>;
  incompleteHintId: string;
}): string | undefined {
  if (inactive === null) return undefined;
  if (inactive.kind === "incomplete") return incompleteHintId;
  return inactive.reasonId ?? undefined;
}
