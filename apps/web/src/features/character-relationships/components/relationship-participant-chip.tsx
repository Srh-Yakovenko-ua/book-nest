"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { isTextClamped } from "@/hooks/use-is-text-clamped";
import { cn } from "@/lib/utils";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { splitCharacterQualifier } from "../model/character-display-name";

const CHIP_LINE_FIT = {
  truncate: "truncate",
  wrap: "break-words whitespace-normal",
} as const;

export type RelationshipParticipantLineFit = keyof typeof CHIP_LINE_FIT;

type RelationshipParticipantChipProps = {
  avatarSize?: "default" | "sm";
  lineFit?: RelationshipParticipantLineFit;
  participant: RelationshipParticipant;
  textRef?: Ref<HTMLSpanElement>;
};

export function hasClampedParticipantName(nameColumn: Nullable<HTMLElement>): boolean {
  if (nameColumn === null) return false;
  return Array.from(nameColumn.children).some(
    (line) => line instanceof HTMLElement && isTextClamped(line),
  );
}

export function RelationshipParticipantChip({
  avatarSize = "sm",
  lineFit = "truncate",
  participant,
  textRef,
}: RelationshipParticipantChipProps) {
  const { name, qualifier } = splitCharacterQualifier(participant.name);
  const lineClassName = CHIP_LINE_FIT[lineFit];
  const accessibleName = [participant.name, participant.distinction].filter(Boolean).join(", ");

  return (
    <span className="flex min-w-0 items-center gap-2" data-slot="relationship-participant-chip">
      <Avatar size={avatarSize}>
        {participant.avatarUrl === null ? null : <AvatarImage alt="" src={participant.avatarUrl} />}
        <AvatarFallback>{participant.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span
        aria-hidden={qualifier === null ? undefined : true}
        className="flex min-w-0 flex-col text-start"
        data-slot="relationship-participant-name"
        ref={textRef}
      >
        <span className={cn("text-sm leading-5", lineClassName)}>{name}</span>
        {qualifier === null ? null : (
          <span
            className={cn("text-xs leading-4 text-muted-foreground", lineClassName)}
            data-slot="relationship-participant-qualifier"
          >
            {qualifier}
          </span>
        )}
        {participant.distinction === undefined ? null : (
          <span className={cn("text-xs leading-4 text-muted-foreground", lineClassName)}>
            {participant.distinction}
          </span>
        )}
      </span>
      {qualifier === null ? null : <span className="sr-only">{accessibleName}</span>}
    </span>
  );
}
