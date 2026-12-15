"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { CharactersCatalogSpoilerFilter } from "../model/characters-catalog-query";

import { CHARACTERS_CATALOG_SPOILER_FILTERS } from "../model/characters-catalog-query";

type CharactersSpoilerFilterProps = {
  onChange: (value: CharactersCatalogSpoilerFilter) => void;
  titleId: string;
  value: CharactersCatalogSpoilerFilter;
};

export function CharactersSpoilerFilter({
  onChange,
  titleId,
  value,
}: CharactersSpoilerFilterProps) {
  const t = useTranslations("characters.catalog.filters");
  const triggerId = useId();

  return (
    <Select onValueChange={(next) => onChange(toSpoilerFilter(next))} value={value}>
      <SelectTrigger
        aria-labelledby={`${titleId} ${triggerId}`}
        className="h-10 w-full data-[size=default]:h-10"
        clearLabel={t("clearSpoilers")}
        id={triggerId}
        isClearable={value !== "all"}
        onClear={() => onChange("all")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CHARACTERS_CATALOG_SPOILER_FILTERS.map((option) => (
          <SelectItem key={option} value={option}>
            {t(`spoilerOptions.${option}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function toSpoilerFilter(value: string): CharactersCatalogSpoilerFilter {
  return CHARACTERS_CATALOG_SPOILER_FILTERS.find((option) => option === value) ?? "all";
}
