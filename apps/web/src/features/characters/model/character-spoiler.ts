import type { CharacterDetailsView, CharacterRevealFieldKey, Nullable } from "@app/shared";

import { CharacterRevealFieldKeySchema } from "@app/shared";

export const ALL_REVEAL_FIELD_KEYS: CharacterRevealFieldKey[] = [
  ...CharacterRevealFieldKeySchema.options,
];

const REVEAL_FOCUS_TARGET_ATTRIBUTE = "data-reveal-target";

export type CharacterRevealControl = {
  conceal: (field: CharacterRevealFieldKey) => void;
  hide: (field: CharacterRevealFieldKey) => void;
  isRevealed: (field: CharacterRevealFieldKey) => boolean;
  onReveal: (field: CharacterRevealFieldKey) => Promise<boolean>;
  pending: Nullable<CharacterRevealFieldKey>;
};

export type SpoilerFieldReveal = {
  field: CharacterRevealFieldKey;
  onHide: () => void;
  onReveal: () => void;
  pending: boolean;
  revealed: boolean;
};

export function addRevealKey(
  current: readonly CharacterRevealFieldKey[],
  key: CharacterRevealFieldKey,
): CharacterRevealFieldKey[] {
  return current.includes(key) ? [...current] : [...current, key];
}

export function characterContentStamp(details: CharacterDetailsView): string {
  return JSON.stringify([
    details.updatedAt,
    details.appearances.map((appearance) => [appearance.id, appearance.updatedAt]),
  ]);
}

export function characterProtectionSignature(details: CharacterDetailsView): string {
  return JSON.stringify([
    characterContentStamp(details),
    details.hiddenFields,
    details.appearances.map((appearance) => appearance.hiddenFields),
    details.aliases.map((alias) => [alias.id, alias.isSpoiler]),
    details.forms.map((form) => [form.id, form.updatedAt]),
  ]);
}

export function findRevealFocusTarget(
  container: ParentNode,
  key: CharacterRevealFieldKey,
): HTMLElement | null {
  return container.querySelector<HTMLElement>(`[${REVEAL_FOCUS_TARGET_ATTRIBUTE}="${key}"]`);
}

export function isFieldHidden(hiddenFields: readonly string[], field: string): boolean {
  return hiddenFields.includes(field);
}

export function revealFocusTarget(key: CharacterRevealFieldKey) {
  return { [REVEAL_FOCUS_TARGET_ATTRIBUTE]: key } as const;
}

export function revealPropsOf(
  reveal: CharacterRevealControl,
  field: CharacterRevealFieldKey,
): SpoilerFieldReveal {
  return {
    field,
    onHide: () => reveal.hide(field),
    onReveal: () => void reveal.onReveal(field),
    pending: reveal.pending === field,
    revealed: reveal.isRevealed(field),
  };
}
