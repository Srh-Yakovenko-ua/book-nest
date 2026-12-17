"use client";

import { useTranslations } from "next-intl";

import type { availabilityOf } from "@/lib/content-state";

import { EntityUnavailableState } from "@/components/entity-unavailable-state";

type CharacterUnavailability = Exclude<ReturnType<typeof availabilityOf>, "available">;

type CharacterUnavailableStateProps = {
  availability: CharacterUnavailability;
  headingLevel: 1 | 2;
};

const UNAVAILABLE_COPY = {
  forbidden: { description: "accessDeniedDescription", title: "accessDeniedTitle" },
  "not-found": { description: "notFoundDescription", title: "notFoundTitle" },
} as const satisfies Record<CharacterUnavailability, { description: string; title: string }>;

export function CharacterUnavailableState({
  availability,
  headingLevel,
}: CharacterUnavailableStateProps) {
  const t = useTranslations("characters.page");
  const copy = UNAVAILABLE_COPY[availability];

  return (
    <EntityUnavailableState
      description={t(copy.description)}
      headingLevel={headingLevel}
      recoveryHref="/my-library"
      recoveryLabel={t("backToLibrary")}
      title={t(copy.title)}
    />
  );
}
