"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { RelationshipAction, RelationshipEditAction } from "../model/relationship-adapter";
import type { RelationshipScope } from "../model/relationship-scope";

import { toRelationshipScopeKey } from "../model/relationship-scope";
import { RelationshipDetailsContent } from "./relationship-details-content";

type RelationshipDetailsDialogProps = {
  onClose: () => void;
  onDelete?: RelationshipAction;
  onEdit?: RelationshipEditAction;
  open: boolean;
  relationshipId: string;
  returnFocusTo?: Nullable<HTMLElement>;
  scope: RelationshipScope;
};

export function RelationshipDetailsDialog({
  onClose,
  onDelete,
  onEdit,
  open,
  relationshipId,
  returnFocusTo,
  scope,
}: RelationshipDetailsDialogProps) {
  const t = useTranslations("relationships.details");
  const contentKey = JSON.stringify([relationshipId, toRelationshipScopeKey(scope)]);

  function returnFocusToOpener(event: Event) {
    if (!returnFocusTo) return;
    event.preventDefault();
    const wasUnmountedWhileOpen = open;
    if (wasUnmountedWhileOpen || !returnFocusTo.isConnected) return;
    returnFocusTo.focus({ preventScroll: true });
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      open={open}
    >
      <DialogContent
        className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl"
        closeLabel={t("close")}
        onCloseAutoFocus={returnFocusToOpener}
      >
        <DialogHeader className="min-w-0 pr-8 text-left">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("description")}</DialogDescription>
        </DialogHeader>
        <RelationshipDetailsContent
          actions={{ onDelete, onEdit }}
          key={contentKey}
          relationshipId={relationshipId}
          scope={scope}
        />
      </DialogContent>
    </Dialog>
  );
}
