import type { BookCharacterView, Nullable, UpdateBookCharacter } from "@app/shared";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

import { CHARACTER_TEXT_MAX } from "@app/shared";
import { z } from "zod";

import { isFieldHidden } from "./character-spoiler";

export type CharacterImpressionFormControl = Control<
  CharacterImpressionFormInput,
  unknown,
  CharacterImpressionFormValues
>;

export type CharacterImpressionFormErrors = FieldErrors<CharacterImpressionFormInput>;

export type CharacterImpressionFormInput = z.input<CharacterImpressionFormSchema>;

export type CharacterImpressionFormRegister = UseFormRegister<CharacterImpressionFormInput>;

export type CharacterImpressionFormTarget =
  { impression: CharacterImpressionFormInput; mode: "edit" } | { mode: "create" };

export type CharacterImpressionFormValues = z.output<CharacterImpressionFormSchema>;

type CharacterImpressionFormMessages = {
  textRequired: string;
  textTooLong: string;
};

type CharacterImpressionFormSchema = ReturnType<typeof buildCharacterImpressionFormSchema>;

type CharacterImpressionInput = Pick<
  UpdateBookCharacter,
  "personalImpression" | "personalImpressionIsSpoiler"
>;

export const CLEARED_CHARACTER_IMPRESSION = {
  personalImpression: null,
  personalImpressionIsSpoiler: false,
} as const satisfies CharacterImpressionInput;

export function buildCharacterImpressionFormSchema(messages: CharacterImpressionFormMessages) {
  return z.object({
    personalImpression: z
      .string()
      .trim()
      .min(1, { error: messages.textRequired })
      .max(CHARACTER_TEXT_MAX.longText, { error: messages.textTooLong }),
    personalImpressionIsSpoiler: z.boolean(),
  });
}

export function characterImpressionFormDefaults(
  target: CharacterImpressionFormTarget,
): CharacterImpressionFormInput {
  if (target.mode === "edit") return target.impression;
  return { personalImpression: "", personalImpressionIsSpoiler: false };
}

export function characterImpressionFormTargetOf(
  appearance: BookCharacterView,
): Nullable<CharacterImpressionFormTarget> {
  if (isFieldHidden(appearance.hiddenFields, "personalImpression")) return null;
  const text = appearance.personalImpression ?? "";
  if (text.trim().length === 0) return { mode: "create" };
  return {
    impression: {
      personalImpression: text,
      personalImpressionIsSpoiler: appearance.personalImpressionIsSpoiler,
    },
    mode: "edit",
  };
}

export function characterImpressionPatch({
  baseline,
  current,
}: {
  baseline: CharacterImpressionFormInput;
  current: CharacterImpressionFormInput;
}): Nullable<CharacterImpressionInput> {
  const saved = toCharacterImpressionInput(baseline);
  const next = toCharacterImpressionInput(current);
  const patch: CharacterImpressionInput = {
    ...(next.personalImpression === saved.personalImpression
      ? {}
      : { personalImpression: next.personalImpression }),
    ...(next.personalImpressionIsSpoiler === saved.personalImpressionIsSpoiler
      ? {}
      : { personalImpressionIsSpoiler: next.personalImpressionIsSpoiler }),
  };
  return Object.keys(patch).length === 0 ? null : patch;
}

export function toCharacterImpressionInput(
  values: CharacterImpressionFormInput,
): CharacterImpressionInput {
  return {
    personalImpression: values.personalImpression.trim(),
    personalImpressionIsSpoiler: values.personalImpressionIsSpoiler,
  };
}
