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
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm leading-none font-medium">{t("focus")}</span>
      <div
        className="flex min-h-11 min-w-0 items-center rounded-lg bg-muted/60 px-3 py-2 sm:min-h-10"
        id={id}
      >
        <RelationshipParticipantChip lineFit="wrap" participant={participant} />
      </div>
    </div>
  );
}
