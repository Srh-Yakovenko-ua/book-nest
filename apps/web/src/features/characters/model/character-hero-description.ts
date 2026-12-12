import type { CharacterDetailsView, Nullable } from "@app/shared";

export function heroDescriptionOf(character: CharacterDetailsView): Nullable<string> {
  const neutral = character.neutralDescription?.trim() ?? "";
  return neutral.length === 0 ? null : neutral;
}
