"use client";

import type { BookCharacterRosterItem } from "@app/shared";

import { normalizeName } from "@app/shared";
import { useTranslations } from "next-intl";

import { useSpeciesLabel } from "@/features/species";

import { BOOK_CHARACTER_ROLE } from "./character-options";

export function useCharacterDistinctions() {
  const t = useTranslations("common");
  const tRole = useTranslations("characters.roleType");
  const speciesLabel = useSpeciesLabel();

  function describe({ roles, species }: BookCharacterRosterItem): string {
    const roleNames = roles
      .filter(({ isSpoiler }) => !isSpoiler)
      .map(({ customRole, roleType }) =>
        roleType === BOOK_CHARACTER_ROLE.custom && customRole !== null
          ? customRole
          : tRole(roleType),
      );
    return [...roleNames, speciesLabel(species)].filter(Boolean).join(" · ");
  }

  return (items: readonly BookCharacterRosterItem[]): ReadonlyMap<string, string> => {
    const uniqueItems = [...new Map(items.map((item) => [item.characterId, item])).values()];
    const distinctions = new Map<string, string>();
    for (const item of uniqueItems) {
      const namesakes = uniqueItems.filter(
        (other) => other !== item && normalizeName(nameOf(other)) === normalizeName(nameOf(item)),
      );
      if (namesakes.length === 0) continue;
      const description = describe(item);
      const isDistinct =
        description !== "" && namesakes.every((other) => describe(other) !== description);
      distinctions.set(item.characterId, isDistinct ? description : t("indistinguishable"));
    }
    return distinctions;
  };
}

export function withDistinctions<Option extends { id: string }>(
  options: readonly Option[],
  distinctions: ReadonlyMap<string, string>,
): (Option & { distinction?: string })[] {
  return options.map((option) => {
    const distinction = distinctions.get(option.id);
    return distinction === undefined ? option : { ...option, distinction };
  });
}

function nameOf({ displayName, name }: BookCharacterRosterItem): string {
  return displayName ?? name;
}
