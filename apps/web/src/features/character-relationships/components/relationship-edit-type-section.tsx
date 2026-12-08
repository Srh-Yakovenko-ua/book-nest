"use client";

import type { CatalogRelationshipType, Nullable, RelationshipDirectionality } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { FormSectionCard } from "@/components/ui/form-section-card";

import type { CreateOrientation } from "../model/relationship-create-semantics";
import type { RelationshipEditParticipantPair } from "../model/relationship-edit-participants";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";

import { toRelationshipRolePair } from "../model/relationship-create-semantics";
import { toRelationshipEditRoleType } from "../model/relationship-edit-type";
import { RelationshipEditAdvancedSettings } from "./relationship-edit-advanced-settings";
import { RelationshipEditTypeFields } from "./relationship-edit-type-fields";
import { RelationshipRoleQuestion } from "./relationship-role-question";

type RelationshipEditTypeSectionProps = {
  advanced: { onOpenChange: (open: boolean) => void; open: boolean };
  control: RelationshipFormControl;
  customDirectionality: RelationshipDirectionality;
  errors: RelationshipFormErrors;
  participants: RelationshipEditParticipantPair;
  role: {
    errorId: Nullable<string>;
    groupRef: Ref<HTMLDivElement>;
    onChange: (orientation: CreateOrientation) => void;
    orientations: readonly CreateOrientation[];
    questionId: string;
    value: Nullable<CreateOrientation>;
  };
  typeActions: {
    onCustomTypeStart: () => void;
    onStandardTypeChange: (type: CatalogRelationshipType) => void;
  };
};

export function RelationshipEditTypeSection({
  advanced,
  control,
  customDirectionality,
  errors,
  participants,
  role,
  typeActions,
}: RelationshipEditTypeSectionProps) {
  const t = useTranslations("relationships.editor.type");
  const [type, customType] = useWatch({ control, name: ["type", "customType"] });
  const rolePair = toRelationshipRolePair({
    customType,
    directionality: customDirectionality,
    source: participants.source,
    target: participants.target,
    type: type === null ? null : toRelationshipEditRoleType(type),
  });

  return (
    <FormSectionCard headingLevel={3} icon="link" title={t("section")}>
      <RelationshipEditTypeFields
        control={control}
        customDirectionality={customDirectionality}
        errors={errors}
        onCustomTypeStart={typeActions.onCustomTypeStart}
        onStandardTypeChange={typeActions.onStandardTypeChange}
      />
      <RelationshipRoleQuestion
        committedCustomName={customType}
        errorId={role.errorId}
        groupRef={role.groupRef}
        onRoleChange={role.onChange}
        orientations={role.orientations}
        pair={rolePair}
        questionId={role.questionId}
        role={role.value}
      />
      <RelationshipEditAdvancedSettings
        control={control}
        errors={errors}
        names={{ source: participants.source.name, target: participants.target.name }}
        onOpenChange={advanced.onOpenChange}
        open={advanced.open}
      />
    </FormSectionCard>
  );
}
