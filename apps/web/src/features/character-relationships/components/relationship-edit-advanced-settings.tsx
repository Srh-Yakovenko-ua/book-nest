"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";

import { FormSectionCard } from "@/components/ui/form-section-card";

import type { RelationshipEditAdvancedSummary } from "../model/relationship-edit-advanced";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";

import {
  hasRelationshipEditAdvancedError,
  toRelationshipEditAdvancedSummary,
} from "../model/relationship-edit-advanced";
import { RelationshipLabelFields } from "./relationship-label-fields";
import { RelationshipSwitchField } from "./relationship-switch-field";

const EDIT_ADVANCED_SETTINGS = {
  canonicalId: "relationship-canonical",
  summaryKeys: {
    canonical: "summaryCanonical",
    canonicalAndLabels: "summaryCanonicalAndLabels",
    labels: "summaryLabels",
  },
} as const satisfies {
  canonicalId: string;
  summaryKeys: Record<RelationshipEditAdvancedSummary, string>;
};

type RelationshipEditAdvancedSettingsProps = {
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  names: { source: Nullable<string>; target: Nullable<string> };
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function RelationshipEditAdvancedSettings({
  control,
  errors,
  names,
  onOpenChange,
  open,
}: RelationshipEditAdvancedSettingsProps) {
  const t = useTranslations("relationships.editor.advanced");
  const tType = useTranslations("relationships.editor.type");
  const [isCanonical, sourceLabel, targetLabel] = useWatch({
    control,
    name: ["isCanonical", "sourceLabel", "targetLabel"],
  });
  const summary = toRelationshipEditAdvancedSummary({ isCanonical, sourceLabel, targetLabel });
  const hasError = hasRelationshipEditAdvancedError((field) => errors[field] !== undefined);
  const { canonicalId, summaryKeys } = EDIT_ADVANCED_SETTINGS;

  return (
    <div className="min-w-0 rounded-xl border border-border">
      <FormSectionCard
        collapse={{
          onOpenChange,
          open: open || hasError,
          summary: summary === null ? undefined : t(summaryKeys[summary]),
        }}
        headingLevel={4}
        icon="settings"
        title={t("section")}
        variant="row"
      >
        <RelationshipSwitchField
          control={control}
          description={tType("canonicalHint")}
          error={errors.isCanonical}
          id={canonicalId}
          label={tType("canonical")}
          name="isCanonical"
        />
        <RelationshipLabelFields control={control} errors={errors} names={names} />
      </FormSectionCard>
    </div>
  );
}
