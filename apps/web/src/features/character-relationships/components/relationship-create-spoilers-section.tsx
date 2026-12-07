"use client";

import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { Separator } from "@/components/ui/separator";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";
import type { RelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";

import { toRelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";
import { RelationshipCreateSubsection } from "./relationship-create-subsection";
import { RelationshipSwitchField } from "./relationship-switch-field";

const CREATE_SPOILERS_SECTION = {
  ids: {
    descriptionSpoiler: "relationship-create-description-spoiler",
    hideRelationship: "relationship-create-hide-relationship",
    typeSpoiler: "relationship-create-type-spoiler",
  },
  summaryKeys: {
    description: "summaryDescription",
    none: "summaryNone",
    type: "summaryType",
    typeAndDescription: "summaryTypeAndDescription",
    wholeRelationship: "summaryWholeRelationship",
  },
} as const satisfies {
  ids: Record<string, string>;
  summaryKeys: Record<RelationshipSpoilerSummary, string>;
};

type RelationshipCreateSpoilersSectionProps = {
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RelationshipCreateSpoilersSection({
  control,
  errors,
  onOpenChange,
  open,
}: RelationshipCreateSpoilersSectionProps) {
  const t = useTranslations("relationships.editor.spoilers");
  const [isTypeSpoiler, isDescriptionSpoiler, hideRelationshipAsSpoiler] = useWatch({
    control,
    name: [
      "bookState.isTypeSpoiler",
      "bookState.isDescriptionSpoiler",
      "bookState.hideRelationshipAsSpoiler",
    ],
  });
  const spoilerErrors = errors.bookState;
  const { ids, summaryKeys } = CREATE_SPOILERS_SECTION;
  const summary = toRelationshipSpoilerSummary({
    hideRelationshipAsSpoiler,
    isDescriptionSpoiler,
    isTypeSpoiler,
  });

  return (
    <RelationshipCreateSubsection
      heading={t("section")}
      onOpenChange={onOpenChange}
      open={open}
      summary={t(summaryKeys[summary])}
    >
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      <RelationshipSwitchField
        control={control}
        description={t("typeHint")}
        error={spoilerErrors?.isTypeSpoiler}
        id={ids.typeSpoiler}
        label={t("type")}
        name="bookState.isTypeSpoiler"
      />
      <RelationshipSwitchField
        control={control}
        description={t("descriptionHint")}
        error={spoilerErrors?.isDescriptionSpoiler}
        id={ids.descriptionSpoiler}
        label={t("description")}
        name="bookState.isDescriptionSpoiler"
      />
      <Separator />
      <RelationshipSwitchField
        control={control}
        description={t("relationshipHint")}
        error={spoilerErrors?.hideRelationshipAsSpoiler}
        id={ids.hideRelationship}
        label={t("relationship")}
        name="bookState.hideRelationshipAsSpoiler"
      />
    </RelationshipCreateSubsection>
  );
}
