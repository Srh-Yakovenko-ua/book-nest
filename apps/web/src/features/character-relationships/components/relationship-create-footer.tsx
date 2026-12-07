"use client";

import type { Nullable } from "@app/shared";
import type { MouseEvent } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

type RelationshipCreateFooterProps = {
  inactive: Nullable<{ reasonId: Nullable<string> }>;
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

  return (
    <DialogFooter className="shrink-0">
      <Button className="max-sm:min-h-11" onClick={onCancel} type="button" variant="secondary">
        {t("cancel")}
      </Button>
      <Button
        aria-describedby={inactive?.reasonId ?? undefined}
        aria-disabled={inactive === null ? undefined : true}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:min-h-11"
        disabled={isBookBlocked || isSubmitting}
        loading={isSubmitting}
        onClick={ignoreRepeatedClick}
        type="submit"
      >
        {t("create")}
      </Button>
    </DialogFooter>
  );
}

function ignoreRepeatedClick(event: MouseEvent<HTMLButtonElement>) {
  if (event.detail > 1) event.preventDefault();
}
