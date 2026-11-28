"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import {
  hasClampedParticipantName,
  RelationshipParticipantChip,
} from "./relationship-participant-chip";

type RelationshipFocusParticipantProps = {
  id: string;
  participant: RelationshipParticipant;
};

export function RelationshipFocusParticipant({
  id,
  participant,
}: RelationshipFocusParticipantProps) {
  const t = useTranslations("relationships.editor.participants");
  const [isFullNameShown, setIsFullNameShown] = useState(false);
  const nameRef = useRef<Nullable<HTMLSpanElement>>(null);

  return (
    <Tooltip
      onOpenChange={(next) =>
        setIsFullNameShown(next && hasClampedParticipantName(nameRef.current))
      }
      open={isFullNameShown}
    >
      <TooltipTrigger asChild>
        <div
          className="flex h-11 min-w-0 items-center justify-between gap-2 rounded-lg bg-muted px-3 text-sm sm:h-10"
          id={id}
        >
          <RelationshipParticipantChip participant={participant} textRef={nameRef} />
          <span className="shrink-0 text-xs text-muted-foreground">{t("focus")}</span>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-80 break-words">{participant.name}</TooltipContent>
    </Tooltip>
  );
}
