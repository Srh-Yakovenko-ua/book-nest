"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { ArrowLeftRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";

import type { SelectionCheck } from "@/lib/selection-check";

import { SelectionCheckStatus } from "@/components/selection-check-status";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";

import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipParticipant,
} from "../model/relationship-form-schema";

import { RelationshipFocusParticipant } from "./relationship-focus-participant";
import { RelationshipParticipantPicker } from "./relationship-participant-picker";

type ParticipantSlotName = "source" | "target";

const PARTICIPANT_COUNTERPART = {
  source: "target",
  target: "source",
} as const satisfies Record<ParticipantSlotName, ParticipantSlotName>;

type RelationshipParticipantFieldsProps = {
  bookId: Nullable<string>;
  check: SelectionCheck;
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  focusCharacter: Nullable<RelationshipParticipant>;
  onParticipantChange: () => void;
  onRetryCheck: () => void;
  onSwap: () => void;
  pairErrorRef: Ref<HTMLParagraphElement>;
};

export function RelationshipParticipantFields({
  bookId,
  check,
  control,
  errors,
  focusCharacter,
  onParticipantChange,
  onRetryCheck,
  onSwap,
  pairErrorRef,
}: RelationshipParticipantFieldsProps) {
  const t = useTranslations("relationships.editor.participants");
  const fieldsId = useId();
  const ids = { bookFirstHint: `${fieldsId}-book-first`, pairError: `${fieldsId}-pair-error` };
  const [source, target] = useWatch({ control, name: ["source", "target"] });
  const focusId = focusCharacter?.id ?? null;
  const focusSlot = toFocusSlot({ focusId, source, target });
  const canSwap = focusSlot === null && source !== null && target !== null;
  const slot = {
    bookFirstHintId: ids.bookFirstHint,
    bookId,
    control,
    disabled: check.kind === "checking",
    onParticipantChange,
  };
  const pairError = errors.root?.pair?.message;

  return (
    <fieldset
      aria-describedby={pairError === undefined ? undefined : ids.pairError}
      className="flex min-w-0 flex-col gap-3"
    >
      <legend className="sr-only">{t("legend")}</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {focusSlot === null ? (
          <>
            <ParticipantPickerField
              {...slot}
              error={errors.source}
              excludedIds={toExcludedIds({ focusId, other: target })}
              label={t("source")}
              name="source"
            />
            <ParticipantPickerField
              {...slot}
              error={errors.target}
              excludedIds={toExcludedIds({ focusId, other: source })}
              label={t("target")}
              name="target"
            />
          </>
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-2">
              <RelationshipFocusParticipant
                id={toParticipantInputId(focusSlot.name)}
                participant={focusSlot.participant}
              />
              <FieldError
                error={errors[focusSlot.name]}
                id={toParticipantErrorId(focusSlot.name)}
              />
            </div>
            <ParticipantPickerField
              {...slot}
              error={errors[PARTICIPANT_COUNTERPART[focusSlot.name]]}
              excludedIds={[focusSlot.participant.id]}
              label={t("target")}
              name={PARTICIPANT_COUNTERPART[focusSlot.name]}
            />
          </>
        )}
      </div>
      <SelectionCheckStatus check={check} onRetry={onRetryCheck} />
      {pairError === undefined ? null : (
        <p
          className="text-sm text-error outline-none"
          id={ids.pairError}
          ref={pairErrorRef}
          role="alert"
          tabIndex={-1}
        >
          {pairError}
        </p>
      )}
      {bookId === null ? (
        <p className="text-xs text-muted-foreground" id={ids.bookFirstHint}>
          {t("bookFirst")}
        </p>
      ) : null}
      {canSwap ? (
        <Button
          className="self-start max-sm:min-h-11"
          onClick={onSwap}
          size="sm"
          type="button"
          variant="ghost"
        >
          <ArrowLeftRight aria-hidden />
          {t("swap")}
        </Button>
      ) : null}
    </fieldset>
  );
}

function ParticipantPickerField({
  bookFirstHintId,
  bookId,
  control,
  disabled,
  error,
  excludedIds,
  label,
  name,
  onParticipantChange,
}: {
  bookFirstHintId: string;
  bookId: Nullable<string>;
  control: RelationshipFormControl;
  disabled: boolean;
  error: RelationshipFormErrors["source"];
  excludedIds: readonly string[];
  label: string;
  name: ParticipantSlotName;
  onParticipantChange: () => void;
}) {
  const inputId = toParticipantInputId(name);
  const errorId = toParticipantErrorId(name);
  const describedBy = [
    error === undefined ? null : errorId,
    bookId === null ? bookFirstHintId : null,
  ].flatMap((id) => (id === null ? [] : [id]));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <RelationshipParticipantPicker
            bookId={bookId}
            describedBy={describedBy.length === 0 ? undefined : describedBy.join(" ")}
            disabled={disabled}
            excludedIds={excludedIds}
            id={inputId}
            invalid={error !== undefined}
            onBlur={field.onBlur}
            onChange={(participant) => {
              field.onChange(participant);
              onParticipantChange();
            }}
            ref={field.ref}
            value={field.value}
            valueFit="wrap"
          />
        )}
      />
      <FieldError error={error} id={errorId} />
    </div>
  );
}

function toExcludedIds({
  focusId,
  other,
}: {
  focusId: Nullable<string>;
  other: Nullable<RelationshipParticipant>;
}): string[] {
  return [focusId, other?.id ?? null].flatMap((id) => (id === null ? [] : [id]));
}

function toFocusSlot({
  focusId,
  source,
  target,
}: {
  focusId: Nullable<string>;
  source: Nullable<RelationshipParticipant>;
  target: Nullable<RelationshipParticipant>;
}): Nullable<{ name: ParticipantSlotName; participant: RelationshipParticipant }> {
  if (focusId === null) return null;
  if (source !== null && source.id === focusId) return { name: "source", participant: source };
  if (target !== null && target.id === focusId) return { name: "target", participant: target };
  return null;
}

function toParticipantErrorId(name: ParticipantSlotName) {
  return `${toParticipantInputId(name)}-error`;
}

function toParticipantInputId(name: ParticipantSlotName) {
  return `relationship-participant-${name}`;
}
