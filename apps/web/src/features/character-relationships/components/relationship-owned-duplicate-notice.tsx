"use client";

import type { RelationshipIdentity } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";

import { useOwnedRelationshipDuplicateLookup } from "../api/use-owned-relationships";
import { RelationshipOwnerConsentDialog } from "./relationship-owner-consent-dialog";

type OwnedDuplicateLookup = "error" | "idle" | "pending";

type RelationshipOwnedDuplicateNoticeProps = {
  identity: RelationshipIdentity;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
};

export function RelationshipOwnedDuplicateNotice({
  identity,
  onOpenExisting,
}: RelationshipOwnedDuplicateNoticeProps) {
  const t = useTranslations("relationships");
  const findOwnedDuplicateId = useOwnedRelationshipDuplicateLookup();
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const [isConsentOpen, setConsentOpen] = useState(false);
  const [lookup, setLookup] = useState<OwnedDuplicateLookup>("idle");

  async function openOwnedRecord(open: RelationshipExistingActionHandler) {
    setLookup("pending");
    try {
      const relationshipId = await findOwnedDuplicateId(identity);
      setLookup(relationshipId === null ? "error" : "idle");
      open(
        relationshipId === null ? { kind: "manageRecords" } : { kind: "editOwned", relationshipId },
      );
    } catch {
      setLookup("error");
    }
  }

  return (
    <Alert className="border-error bg-error-soft px-3 py-2.5 text-error" role="group">
      <UiIcon name="alert-circle" size={16} />
      <div className="col-start-2 flex min-w-0 flex-col gap-1" role="alert">
        <AlertTitle className="text-sm font-semibold wrap-break-word text-foreground">
          {t("editor.existing.ownedDuplicate")}
        </AlertTitle>
        {lookup === "error" ? (
          <AlertDescription className="wrap-break-word text-foreground">
            {t("owner.lookupError")}
          </AlertDescription>
        ) : null}
      </div>
      {onOpenExisting === undefined ? null : (
        <div className="col-start-2 mt-1.5 min-w-0">
          <Button
            className="max-sm:min-h-11"
            loading={lookup === "pending"}
            onClick={() => setConsentOpen(true)}
            ref={openButtonRef}
            type="button"
            variant="outline"
          >
            {t("editor.existing.actions.editOwned")}
          </Button>
          <RelationshipOwnerConsentDialog
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              openButtonRef.current?.focus({ preventScroll: true });
            }}
            onConfirm={() => void openOwnedRecord(onOpenExisting)}
            onOpenChange={setConsentOpen}
            open={isConsentOpen}
          />
        </div>
      )}
    </Alert>
  );
}
