"use client";

import { useId } from "react";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipParticipantChip } from "./relationship-participant-chip";

type RelationshipParticipantInfoProps = {
  id?: string;
  label: string;
  participant: RelationshipParticipant;
};

export function RelationshipParticipantInfo({
  id,
  label,
  participant,
}: RelationshipParticipantInfoProps) {
  const labelId = useId();

  return (
    <div aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2" role="group">
      <span className="text-sm leading-none font-medium" id={labelId}>
        {label}
      </span>
      <div
        className="flex min-h-11 min-w-0 items-center rounded-lg bg-muted/60 px-3 py-2 sm:min-h-10"
        id={id}
      >
        <RelationshipParticipantChip lineFit="wrap" participant={participant} />
      </div>
    </div>
  );
}
