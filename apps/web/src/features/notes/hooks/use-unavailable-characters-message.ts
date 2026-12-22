import type { Nullable } from "@app/shared";

import { useFormatter, useTranslations } from "next-intl";

import type { NoteCharacterOption } from "../model/note-characters";

import { noteCharacterIdentity } from "../model/note-characters";

export function useUnavailableCharactersMessage() {
  const t = useTranslations("notes.errors");
  const format = useFormatter();

  return (characters: readonly NoteCharacterOption[]): Nullable<string> => {
    const unavailable = characters.filter(({ isUnavailable }) => isUnavailable);
    if (unavailable.length === 0) return null;
    return t("charactersGone", {
      count: unavailable.length,
      names: format.list(unavailable.map(noteCharacterIdentity), { type: "conjunction" }),
    });
  };
}
