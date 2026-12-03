"use client";

import type { Nullable, RelationshipType } from "@app/shared";

import { isCatalogRelationshipType } from "@app/shared";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import { TruncatedText } from "@/components/truncated-text";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { CreateOrientation } from "../model/relationship-create-semantics";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import {
  CREATE_ORIENTATIONS,
  toCreateOrientation,
  toEffectiveCreateEndpoints,
} from "../model/relationship-create-semantics";
import { useRelationshipSemanticsText } from "../model/use-relationship-semantics-text";

type OrientationEndpointValue = {
  name: string;
  role: Nullable<string>;
};

type RelationshipOrientationFieldProps = {
  customType: string;
  onOrientationChange: (orientation: CreateOrientation) => void;
  orientation: CreateOrientation;
  participantA: RelationshipParticipant;
  participantB: RelationshipParticipant;
  type: RelationshipType;
};

export function RelationshipOrientationField({
  customType,
  onOrientationChange,
  orientation,
  participantA,
  participantB,
  type,
}: RelationshipOrientationFieldProps) {
  const t = useTranslations("relationships.editor.orientation");
  const locale = useLocale();
  const text = useRelationshipSemanticsText();
  const fieldId = useId();
  const legendId = `${fieldId}-legend`;
  const hintId = `${fieldId}-hint`;

  function endpointText({ name, role }: OrientationEndpointValue): string {
    if (role === null) return name;
    return t.markup("endpoint", {
      name,
      nameText: (chunks) => chunks,
      role,
      roleText: (chunks) => chunks,
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-medium text-foreground" id={legendId}>
        {t("legend")}
      </span>
      <RadioGroup
        aria-describedby={hintId}
        aria-labelledby={legendId}
        onValueChange={(next) => {
          const parsed = toCreateOrientation(next);
          if (parsed !== null) onOrientationChange(parsed);
        }}
        value={orientation}
      >
        {CREATE_ORIENTATIONS.map((option) => {
          const { source, target } = toEffectiveCreateEndpoints({
            directionality: "directed",
            orientation: option,
            participantA,
            participantB,
          });
          const roles = text.endpointRoles({ customName: customType, source, target, type });
          const sourceEndpoint = {
            name: source.name,
            role: isCatalogRelationshipType(type)
              ? roles.source.toLocaleLowerCase(locale)
              : roles.source,
          };
          const targetEndpoint = {
            name: target.name,
            role: roles.target?.toLocaleLowerCase(locale) ?? null,
          };
          const optionId = `${fieldId}-${option}`;
          return (
            <Label
              className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 font-normal sm:min-h-10"
              htmlFor={optionId}
              key={option}
            >
              <RadioGroupItem
                aria-label={t("option", {
                  source: endpointText(sourceEndpoint),
                  target: endpointText(targetEndpoint),
                })}
                id={optionId}
                value={option}
              />
              <span
                aria-hidden
                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1"
              >
                <OrientationEndpoint {...sourceEndpoint} />
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                <OrientationEndpoint {...targetEndpoint} />
              </span>
            </Label>
          );
        })}
      </RadioGroup>
      <p className="text-xs text-muted-foreground" id={hintId}>
        {t("hint")}
      </p>
    </div>
  );
}

function OrientationEndpoint({ name, role }: OrientationEndpointValue) {
  const t = useTranslations("relationships.editor.orientation");

  if (role === null) return <TruncatedText text={name} />;
  return (
    <span className="flex max-w-full min-w-0 flex-wrap gap-x-1">
      {t.rich("endpoint", {
        name,
        nameText: () => <TruncatedText text={name} />,
        role,
        roleText: (chunks) => <span className="min-w-0 break-words">{chunks}</span>,
      })}
    </span>
  );
}
