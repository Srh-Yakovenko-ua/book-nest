"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormSectionCard } from "@/components/ui/form-section-card";

import type { RelationshipEditParticipantPair } from "../model/relationship-edit-participants";
import type { RelationshipCreateExistingBlock } from "../model/use-relationship-create-existing";

import { RelationshipCreateExisting } from "./relationship-create-existing";
import { RelationshipParticipantInfo } from "./relationship-participant-info";

type RelationshipEditParticipantsProps = {
  others: {
    block: Nullable<RelationshipCreateExistingBlock>;
    onRetryFocusLost: () => void;
  };
  participants: RelationshipEditParticipantPair;
};

export function RelationshipEditParticipants({
  others,
  participants,
}: RelationshipEditParticipantsProps) {
  const t = useTranslations("relationships.editor.participants");

  return (
    <FormSectionCard headingLevel={3} icon="users-round" title={t("legend")}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <RelationshipParticipantInfo label={t("source")} participant={participants.source} />
        <RelationshipParticipantInfo label={t("target")} participant={participants.target} />
      </div>
      <p className="text-xs text-muted-foreground">{t("locked")}</p>
      {others.block === null ? null : (
        <RelationshipCreateExisting
          {...others.block}
          copy="others"
          onOpenExisting={undefined}
          onRetryFocusLost={others.onRetryFocusLost}
        />
      )}
    </FormSectionCard>
  );
}
