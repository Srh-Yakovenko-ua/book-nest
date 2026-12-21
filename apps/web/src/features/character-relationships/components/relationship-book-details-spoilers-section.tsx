"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { useWatch } from "react-hook-form";

import { FormSectionCard } from "@/components/ui/form-section-card";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";
import type { RelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";

import { toRelationshipSpoilerSummary } from "../model/relationship-spoiler-summary";
import { RelationshipSwitchField } from "./relationship-switch-field";

const BOOK_DETAILS_SPOILERS_SECTION = {
  rowClassName: "rounded-lg border border-border bg-field/60 px-3 py-2.5",
  summaryKeys: {
    description: "summaryDescription",
    none: "summaryNone",
    type: "summaryType",
    typeAndDescription: "summaryTypeAndDescription",
    wholeRelationship: "summaryWholeRelationship",
  },
} as const satisfies {
  rowClassName: string;
  summaryKeys: Record<RelationshipSpoilerSummary, string>;
};

type RelationshipBookDetailsSpoilersSectionProps = {
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RelationshipBookDetailsSpoilersSection({
  control,
  errors,
  onOpenChange,
  open,
}: RelationshipBookDetailsSpoilersSectionProps) {
  const t = useTranslations("relationships.editor.spoilers");
  const fieldsId = useId();
  const ids = {
    descriptionSpoiler: `${fieldsId}-description-spoiler`,
    hideRelationship: `${fieldsId}-hide-relationship`,
    typeSpoiler: `${fieldsId}-type-spoiler`,
  };
  const [isTypeSpoiler, isDescriptionSpoiler, hideRelationshipAsSpoiler] = useWatch({
    control,
    name: [
      "bookState.isTypeSpoiler",
      "bookState.isDescriptionSpoiler",
      "bookState.hideRelationshipAsSpoiler",
    ],
  });
  const spoilerErrors = errors.bookState;
  const { rowClassName, summaryKeys } = BOOK_DETAILS_SPOILERS_SECTION;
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
            description={t("hideRelationshipHint")}
            error={spoilerErrors?.hideRelationshipAsSpoiler}
            id={ids.hideRelationship}
            label={t("relationship")}
            name="bookState.hideRelationshipAsSpoiler"
          />
        </div>
        <div className={rowClassName}>
          <RelationshipSwitchField
            control={control}
            description={t("hideTypeHint")}
            disabled={hideRelationshipAsSpoiler}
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
            disabled={hideRelationshipAsSpoiler}
            error={spoilerErrors?.isDescriptionSpoiler}
            id={ids.descriptionSpoiler}
            label={t("hideDescription")}
            name="bookState.isDescriptionSpoiler"
          />
        </div>
        <p className="text-xs text-muted-foreground empty:-mt-2" role="status">
          {hideRelationshipAsSpoiler ? t("wholeRelationshipPriority") : null}
        </p>
      </div>
    </FormSectionCard>
  );
}
