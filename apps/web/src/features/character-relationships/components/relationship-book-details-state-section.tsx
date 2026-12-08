"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";
import type { UseFormRegister } from "react-hook-form";

import { RelationshipBookStateStatusSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";

import { ChipGroup } from "@/components/ui/chip-group";
import { FieldError } from "@/components/ui/field-error";
import { FormSectionCard } from "@/components/ui/form-section-card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipFormInput,
} from "../model/relationship-form-schema";

import { RELATIONSHIP_FORM_LIMITS } from "../model/relationship-form-schema";
import { useRelationshipLabels } from "../model/use-relationship-labels";

const BOOK_DETAILS_STATE_SECTION = {
  summarySeparator: " · ",
} as const;

type RelationshipBookDetailsStateSectionProps = {
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  onOpenChange: (open: boolean) => void;
  onStatusEnded: () => void;
  open: boolean;
  register: UseFormRegister<RelationshipFormInput>;
  statusRef: Ref<HTMLDivElement>;
};

export function RelationshipBookDetailsStateSection({
  control,
  errors,
  onOpenChange,
  onStatusEnded,
  open,
  register,
  statusRef,
}: RelationshipBookDetailsStateSectionProps) {
  const t = useTranslations("relationships.editor.state");
  const labels = useRelationshipLabels();
  const fieldsId = useId();
  const ids = {
    description: `${fieldsId}-description`,
    descriptionCounter: `${fieldsId}-description-counter`,
    descriptionError: `${fieldsId}-description-error`,
  };
  const [status, description, endedChapter, endedPage, endedAudio] = useWatch({
    control,
    name: [
      "bookState.status",
      "bookState.description",
      "bookState.endedChapter",
      "bookState.endedPage",
      "bookState.endedAudio",
    ],
  });
  const hasEndedPosition =
    endedChapter.trim() !== "" || endedPage !== null || endedAudio.trim() !== "";
  const descriptionError = errors.bookState?.description;
  const descriptionDescribedBy = [
    ids.descriptionCounter,
    ...(descriptionError === undefined ? [] : [ids.descriptionError]),
  ].join(" ");
  const summary = [
    labels.status(status),
    description.trim() === "" ? t("summaryNoDescription") : t("summaryHasDescription"),
  ].join(BOOK_DETAILS_STATE_SECTION.summarySeparator);

  function toStatusNote(): Nullable<string> {
    if (status === "hidden") return t("statusHint", { secret: labels.status("hidden") });
    if (status === "ended" && !hasEndedPosition) return t("endedWithoutPositionHint");
    return null;
  }

  return (
    <FormSectionCard
      collapse={{ onOpenChange, open, summary }}
      headingLevel={4}
      icon="note"
      title={t("section")}
      variant="row"
    >
      <div className="flex min-w-0 flex-col gap-2" ref={statusRef}>
        <span className="text-sm font-medium text-foreground">{t("status")}</span>
        <Controller
          control={control}
          name="bookState.status"
          render={({ field }) => (
            <ChipGroup
              label={t("status")}
              mode="single"
              onValueChange={(next) => {
                const parsed = RelationshipBookStateStatusSchema.safeParse(next);
                if (!parsed.success) return;
                if (parsed.data === "ended" && field.value !== "ended") onStatusEnded();
                field.onChange(parsed.data);
              }}
              options={RelationshipBookStateStatusSchema.options.map((option) => ({
                label: labels.status(option),
                value: option,
              }))}
              size="sm"
              value={field.value}
            />
          )}
        />
        <p className="text-xs text-muted-foreground empty:-mt-2" role="status">
          {toStatusNote()}
        </p>
        <FieldError error={errors.bookState?.status} />
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={ids.description}>
          {t("description")}{" "}
          <span className="font-normal text-muted-foreground">{t("optional")}</span>
        </Label>
        <Textarea
          aria-describedby={descriptionDescribedBy}
          aria-invalid={descriptionError !== undefined}
          className="min-h-20"
          id={ids.description}
          maxLength={RELATIONSHIP_FORM_LIMITS.descriptionMax}
          placeholder={t("descriptionPlaceholder")}
          {...register("bookState.description")}
        />
        <div className="flex min-w-0 items-start justify-between gap-3">
          <FieldError error={descriptionError} id={ids.descriptionError} />
          <p
            className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums"
            id={ids.descriptionCounter}
          >
            {t("descriptionCounter", {
              count: description.length,
              max: RELATIONSHIP_FORM_LIMITS.descriptionMax,
            })}
          </p>
        </div>
      </div>
    </FormSectionCard>
  );
}
