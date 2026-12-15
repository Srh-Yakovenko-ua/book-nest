"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { ChipGroup } from "@/components/ui/chip-group";
import { assertNever } from "@/lib/assert-never";

const PRESENCE_OPTIONS = ["any", "yes", "no"] as const;

type Presence = (typeof PRESENCE_OPTIONS)[number];

type PresenceFilterFieldProps = {
  label: string;
  labels?: Record<Presence, string>;
  onChange: (value: Nullable<boolean>) => void;
  value: Nullable<boolean>;
};

export function PresenceFilterField({ label, labels, onChange, value }: PresenceFilterFieldProps) {
  const t = useTranslations("common.filters.presence");

  return (
    <ChipGroup
      label={label}
      mode="single"
      onValueChange={(next) => {
        const match = PRESENCE_OPTIONS.find((option) => option === next);
        if (match !== undefined) onChange(presenceToFlag(match));
      }}
      options={PRESENCE_OPTIONS.map((option) => ({
        label: labels?.[option] ?? t(option),
        value: option,
      }))}
      size="sm"
      value={flagToPresence(value)}
    />
  );
}

function flagToPresence(flag: Nullable<boolean>): Presence {
  if (flag === null) return "any";
  return flag ? "yes" : "no";
}

function presenceToFlag(presence: Presence): Nullable<boolean> {
  switch (presence) {
    case "any":
      return null;
    case "no":
      return false;
    case "yes":
      return true;
    default:
      return assertNever(presence);
  }
}
