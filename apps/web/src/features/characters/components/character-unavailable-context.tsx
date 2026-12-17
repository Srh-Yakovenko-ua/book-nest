"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { getCharacterDetailsPath } from "../model/character-routes";

type CharacterUnavailableContextProps = {
  characterId: string;
  headingLevel: 1 | 2;
};

export function CharacterUnavailableContext({
  characterId,
  headingLevel,
}: CharacterUnavailableContextProps) {
  const t = useTranslations("characters.page");
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <div
      className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center"
      role="alert"
    >
      <span className="grid size-14 place-items-center rounded-full bg-accent text-icon">
        <UiIcon name="lock" size={24} />
      </span>
      <Heading className="font-heading text-2xl text-ink">{t("unavailableTitle")}</Heading>
      <p className="text-sm text-muted-foreground">{t("unavailableDescription")}</p>
      <Button asChild variant="secondary">
        <Link href={getCharacterDetailsPath({ characterId })}>{t("openGlobalProfile")}</Link>
      </Button>
    </div>
  );
}
