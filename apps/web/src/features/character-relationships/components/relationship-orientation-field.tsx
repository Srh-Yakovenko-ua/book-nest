"use client";

import type { RelationshipDirectionality, RelationshipType } from "@app/shared";
import type { ReactNode } from "react";

import { collapseSpaces } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { CreateOrientation } from "../model/relationship-create-semantics";
import type { RelationshipParticipant } from "../model/relationship-form-schema";
import type {
  RelationshipRoleLinesView,
  RelationshipRoleSentenceView,
} from "../model/use-relationship-semantics-text";

import { toCreateOrientation } from "../model/relationship-create-semantics";
import { useRelationshipSemanticsText } from "../model/use-relationship-semantics-text";
import { RelationshipSideRoleText } from "./relationship-side-role-text";

type RelationshipOrientationFieldProps = {
  customType: string;
  directionality: RelationshipDirectionality;
  onOrientationChange: (orientation: CreateOrientation) => void;
  orientation: CreateOrientation;
  participantA: RelationshipParticipant;
  participantB: RelationshipParticipant;
  type: RelationshipType;
};

type RoleOptionCardProps = {
  children: ReactNode;
  fieldId: string;
  option: RelationshipRoleLinesView | RelationshipRoleSentenceView;
};

export function RelationshipOrientationField({
  customType,
  directionality,
  onOrientationChange,
  orientation,
  participantA,
  participantB,
  type,
}: RelationshipOrientationFieldProps) {
  const t = useTranslations("relationships.editor.orientation");
  const text = useRelationshipSemanticsText();
  const fieldId = useId();
  const legendId = `${fieldId}-legend`;
  const hintId = `${fieldId}-hint`;
  const choice = text.roleChoice({
    customName: collapseSpaces(customType),
    directionality,
    participantA,
    participantB,
    type,
  });

  if (choice.kind === "statement") {
    return (
      <div aria-labelledby={legendId} className="flex min-w-0 flex-col gap-2" role="group">
        <span className="text-sm font-medium text-foreground" id={legendId}>
          {t("rolesLegend")}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-border px-3 py-2 text-sm">
          <RoleLines view={choice.option} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-medium text-foreground" id={legendId}>
        {choice.kind === "roles" ? t("rolesLegend") : t("legend")}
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
        {choice.kind === "roles"
          ? choice.options.map((option) => (
              <RoleOptionCard fieldId={fieldId} key={option.orientation} option={option}>
                <RoleLines view={option} />
              </RoleOptionCard>
            ))
          : choice.options.map((option) => (
              <RoleOptionCard fieldId={fieldId} key={option.orientation} option={option}>
                <span className="wrap-anywhere text-foreground">{option.text}</span>
              </RoleOptionCard>
            ))}
      </RadioGroup>
      <p className="text-xs text-muted-foreground" id={hintId}>
        {choice.kind === "roles" ? t("rolesHint") : t("hint")}
      </p>
    </div>
  );
}

function RoleLines({ view }: { view: RelationshipRoleLinesView }) {
  const [first, second] = view.lines;

  return (
    <>
      <span className="text-foreground">
        <RelationshipSideRoleText name={first.name} role={first.role} />
      </span>
      <span className="text-foreground">
        <RelationshipSideRoleText name={second.name} role={second.role} />
      </span>
    </>
  );
}

function RoleOptionCard({ children, fieldId, option }: RoleOptionCardProps) {
  const optionId = `${fieldId}-${option.orientation}`;

  return (
    <Label
      className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 leading-snug font-normal transition-colors has-data-checked:border-primary has-data-checked:bg-primary/5 sm:min-h-10"
      htmlFor={optionId}
    >
      <RadioGroupItem
        aria-label={option.text}
        className="mt-0.5"
        id={optionId}
        value={option.orientation}
      />
      <span aria-hidden className="flex min-w-0 flex-1 flex-col gap-0.5">
        {children}
      </span>
    </Label>
  );
}
