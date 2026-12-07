"use client";

import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { FormSectionCard } from "@/components/ui/form-section-card";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";
import type { RelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";

import { toRelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";
import { RelationshipSwitchField } from "./relationship-switch-field";

const CREATE_SPOILERS_SECTION = {
  ids: {
    descriptionSpoiler: "relationship-create-description-spoiler",
    hideRelationship: "relationship-create-hide-relationship",
    typeSpoiler: "relationship-create-type-spoiler",
  },
  rowClassName: "rounded-lg border border-border bg-field/60 px-3 py-2.5",
  summaryKeys: {
    description: "summaryDescription",
    none: "summaryNone",
    type: "summaryType",
    typeAndDescription: "summaryTypeAndDescription",
    wholeRelationship: "summaryWholeRelationship",
  },
} as const satisfies {
  ids: Record<string, string>;
  rowClassName: string;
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
  const { ids, rowClassName, summaryKeys } = CREATE_SPOILERS_SECTION;
  const summary = toRelationshipSpoilerSummary({
    hideRelationshipAsSpoiler,
    isDescriptionSpoiler,
    isTypeSpoiler,
  });

  return (
    <FormSectionCard
      collapse={{ onOpenChange, open, summary: t(summaryKeys[summary]) }}
      headingLevel={4}
      icon="eye-off"
      title={t("section")}
      variant="row"
    >
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      <div className="flex flex-col gap-2">
        <div className={rowClassName}>
          <RelationshipSwitchField
            control={control}
            description={t("hideTypeHint")}
            error={spoilerErrors?.isTypeSpoiler}
            id={ids.typeSpoiler}
            label={t("hideType")}
            name="bookState.isTypeSpoiler"
          />
        </div>
        <div className={rowClassName}>
          <RelationshipSwitchField
            control={control}
            description={t("hideDescriptionHint")}
            error={spoilerErrors?.isDescriptionSpoiler}
            id={ids.descriptionSpoiler}
            label={t("hideDescription")}
            name="bookState.isDescriptionSpoiler"
          />
        </div>
        <div className={rowClassName}>
          <RelationshipSwitchField
            control={control}
            description={t("hideRelationshipHint")}
            error={spoilerErrors?.hideRelationshipAsSpoiler}
            id={ids.hideRelationship}
            label={t("relationship")}
            name="bookState.hideRelationshipAsSpoiler"
          />
        </div>
        <p className="text-xs text-muted-foreground empty:-mt-2" role="status">
          {hideRelationshipAsSpoiler ? t("wholeRelationshipPriority") : null}
        </p>
      </div>
    </FormSectionCard>
  );
}
