"use client";

import { useTranslations } from "next-intl";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipParticipantChip } from "./relationship-participant-chip";

type RelationshipFocusParticipantProps = {
  id: string;
  participant: RelationshipParticipant;
};

export function RelationshipFocusParticipant({
  id,
  participant,
}: RelationshipFocusParticipantProps) {
  const t = useTranslations("relationships.editor.participants");

  return (
    <div className="flex min-w-0 items-center" id={id}>
      <span className="sr-only">{t("focus")}</span>
      <RelationshipParticipantChip lineFit="wrap" participant={participant} />
    </div>
  );
}
