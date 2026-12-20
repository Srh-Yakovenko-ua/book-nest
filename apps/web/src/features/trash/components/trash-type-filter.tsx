"use client";

import type { Nullable, TrashEntityType, TrashSummaryView } from "@app/shared";

import { TrashEntityTypeSchema } from "@app/shared";
import { useTranslations } from "next-intl";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_TYPES = "all";

type TrashTypeFilterProps = {
  countsByType: Nullable<TrashSummaryView["countsByType"]>;
  onChange: (type: Nullable<TrashEntityType>) => void;
  value: Nullable<TrashEntityType>;
};

export function TrashTypeFilter({ countsByType, onChange, value }: TrashTypeFilterProps) {
  const t = useTranslations("trash.filter");
  const tTypes = useTranslations("trash.typesPlural");
  const selectedLabel = value === null ? t("all") : tTypes(value);

  return (
    <Select onValueChange={(next) => onChange(toEntityType(next))} value={value ?? ALL_TYPES}>
      <SelectTrigger className="w-full sm:w-56">
        <SelectValue>{t("trigger", { type: selectedLabel })}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_TYPES}>{t("all")}</SelectItem>
        {TrashEntityTypeSchema.options.map((type) => (
          <SelectItem key={type} value={type}>
            {countsByType === null
              ? tTypes(type)
              : t("option", { count: countsByType[type], type: tTypes(type) })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function toEntityType(value: string): Nullable<TrashEntityType> {
  const parsed = TrashEntityTypeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
