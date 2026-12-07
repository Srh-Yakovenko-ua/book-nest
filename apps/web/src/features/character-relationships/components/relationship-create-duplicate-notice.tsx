"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";
import type { RelationshipCreateDuplicate } from "../model/use-relationship-create-existing";

import { RelationshipExistingActions } from "./relationship-existing-actions";

type RelationshipCreateDuplicateNoticeProps = RelationshipCreateDuplicate & {
  messageId: string;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
  ref: Ref<HTMLDivElement>;
};

export function RelationshipCreateDuplicateNotice({
  actions,
  messageId,
  onOpenExisting,
  ref,
}: RelationshipCreateDuplicateNoticeProps) {
  const t = useTranslations("relationships.editor.errors");

  return (
    <div
      aria-labelledby={messageId}
      className={cn(
        RETRY_FOCUS_RING.onTarget,
        "-mx-2 flex min-w-0 flex-col gap-2 rounded-md px-2 py-1.5",
      )}
      ref={ref}
      role="group"
      tabIndex={-1}
    >
      <p className="text-xs text-destructive" id={messageId} role="alert">
        {t("duplicateCreate")}
      </p>
      {onOpenExisting === undefined || actions.length === 0 ? null : (
        <RelationshipExistingActions actions={actions} onOpenExisting={onOpenExisting} />
      )}
    </div>
  );
}
