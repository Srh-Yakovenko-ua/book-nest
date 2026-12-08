"use client";

import { useTranslations } from "next-intl";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipParticipantInfo } from "./relationship-participant-info";

type RelationshipFocusParticipantProps = {
  id: string;
  participant: RelationshipParticipant;
};

export function RelationshipFocusParticipant({
  id,
  participant,
}: RelationshipFocusParticipantProps) {
  const t = useTranslations("relationships.editor.participants");

  return <RelationshipParticipantInfo id={id} label={t("focus")} participant={participant} />;
}
