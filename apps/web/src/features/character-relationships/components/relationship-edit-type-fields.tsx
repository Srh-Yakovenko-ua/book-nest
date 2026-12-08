"use client";

import type { CatalogRelationshipType, RelationshipDirectionality } from "@app/shared";

import { useTranslations } from "next-intl";
import { Controller, useWatch } from "react-hook-form";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";

import { RelationshipCustomTypeCombobox } from "./relationship-custom-type-combobox";
import { RelationshipTypeSearchPicker } from "./relationship-type-search-picker";

const EDIT_TYPE_FIELD_IDS = {
  customTypeError: "relationship-custom-type-error",
  type: "relationship-type",
  typeError: "relationship-type-error",
} as const;

type RelationshipEditTypeFieldsProps = {
  control: RelationshipFormControl;
  customDirectionality: RelationshipDirectionality;
  errors: RelationshipFormErrors;
  onCustomTypeStart: () => void;
  onStandardTypeChange: (type: CatalogRelationshipType) => void;
};

export function RelationshipEditTypeFields({
  control,
  customDirectionality,
  errors,
  onCustomTypeStart,
  onStandardTypeChange,
}: RelationshipEditTypeFieldsProps) {
  const t = useTranslations("relationships.editor.type");
  const type = useWatch({ control, name: "type" });
  const ids = EDIT_TYPE_FIELD_IDS;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={ids.type}>{t("label")}</Label>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <RelationshipTypeSearchPicker
              describedBy={errors.type ? ids.typeError : undefined}
              id={ids.type}
              invalid={errors.type !== undefined}
              onBlur={field.onBlur}
              onCustomTypeStart={onCustomTypeStart}
              onTypeChange={onStandardTypeChange}
              preferInitialFocus={field.value !== "custom"}
              ref={field.ref}
              value={field.value}
            />
          )}
        />
        <FieldError error={errors.type} id={ids.typeError} />
      </div>

      {type === "custom" ? (
        <div className="flex min-w-0 flex-col gap-2">
          <span aria-hidden className="text-sm font-medium text-foreground">
            {t("customLabel")}
          </span>
          <Controller
            control={control}
            name="customType"
            render={({ field }) => (
              <RelationshipCustomTypeCombobox
                describedBy={errors.customType ? ids.customTypeError : undefined}
                directionality={customDirectionality}
                invalid={errors.customType !== undefined}
                label={t("customLabel")}
                onBlur={field.onBlur}
                onChange={field.onChange}
                onPick={(choice) => field.onChange(choice.name)}
                ref={field.ref}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.customType} id={ids.customTypeError} />
        </div>
      ) : null}
    </div>
  );
}
