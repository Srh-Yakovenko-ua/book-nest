"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type {
  RelationshipExistingAction,
  RelationshipExistingActionHandler,
} from "../model/relationship-existing-action";

const EXISTING_ACTION_VARIANT = {
  addBookDetails: "tonal",
  editOwned: "outline",
  manageRecords: "outline",
  openDetails: "outline",
} as const satisfies Record<RelationshipExistingAction["kind"], "outline" | "tonal">;

type RelationshipExistingActionsProps = {
  actions: readonly RelationshipExistingAction[];
  onOpenExisting: RelationshipExistingActionHandler;
};

export function RelationshipExistingActions({
  actions,
  onOpenExisting,
}: RelationshipExistingActionsProps) {
  const t = useTranslations("relationships.editor.existing.actions");

  return (
    <div className="flex min-w-0 flex-wrap gap-2">
      {actions.map((action) => (
        <Button
          className="max-sm:min-h-11"
          key={action.kind}
          onClick={() => onOpenExisting(action)}
          size="card"
          type="button"
          variant={EXISTING_ACTION_VARIANT[action.kind]}
        >
          {t(action.kind)}
        </Button>
      ))}
    </div>
  );
}
