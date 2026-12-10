"use client";

import type {
  BookCharacterView,
  CharacterAttitude,
  CharacterDetailsView,
  Nullable,
} from "@app/shared";

import { CharacterAttitudeSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { toast } from "sonner";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { useUpdateCharacter } from "../api/use-update-character";
import { ATTITUDE_OPTIONS } from "../model/character-options";
import { useLatestAttitudeSave } from "../model/use-latest-attitude-save";
import { CharacterRailCard } from "./character-rail-card";

type CharacterAttitudeCardProps = {
  appearance: BookCharacterView | undefined;
  character: CharacterDetailsView;
};

const ATTITUDE_SELECT = {
  inherit: "inherit",
  unset: "",
} as const;

export function CharacterAttitudeCard({ appearance, character }: CharacterAttitudeCardProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const tCommon = useTranslations("common");
  const tAttitude = useTranslations("characters.attitude");
  const tEdit = useTranslations("characters.edit");
  const tToast = useTranslations("characters.toast");
  const globalId = useId();
  const bookId = useId();
  const updateCharacter = useUpdateCharacter();
  const updateBookCharacter = useUpdateBookCharacter();

  const savedGlobalAttitude =
    updateCharacter.data === undefined
      ? character.globalAttitude
      : updateCharacter.data.globalAttitude;
  const savedAppearance = updateBookCharacter.data?.appearances.find(
    (entry) => entry.bookId === appearance?.bookId,
  );
  const savedBookAttitude =
    savedAppearance === undefined ? (appearance?.attitude ?? null) : savedAppearance.attitude;

  async function saveGlobalAttitude(globalAttitude: Nullable<CharacterAttitude>) {
    try {
      await updateCharacter.mutateAsync({ characterId: character.id, input: { globalAttitude } });
    } catch {
      toast.error(tToast("updateError"));
    }
  }

  async function saveBookAttitude(attitude: Nullable<CharacterAttitude>) {
    if (appearance === undefined) return;
    try {
      await updateBookCharacter.mutateAsync({
        bookId: appearance.bookId,
        characterId: character.id,
        input: { attitude },
      });
    } catch {
      toast.error(tToast("updateError"));
    }
  }

  const globalChoice = useLatestAttitudeSave({
    save: saveGlobalAttitude,
    saved: savedGlobalAttitude,
  });
  const bookChoice = useLatestAttitudeSave({
    save: saveBookAttitude,
    saved: savedBookAttitude,
  });

  return (
    <CharacterRailCard title={t("title")}>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={globalId}>
          {t("global")}
        </label>
        <Select
          onValueChange={(value) => globalChoice.choose(toAttitude(value))}
          value={globalChoice.attitude ?? ATTITUDE_SELECT.unset}
        >
          <SelectTrigger
            className="w-full data-[size=default]:h-10"
            clearLabel={tCommon("clear")}
            id={globalId}
            isClearable
            onClear={() => globalChoice.choose(null)}
          >
            <SelectValue placeholder={tEdit("attitudePlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {ATTITUDE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {tAttitude(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {appearance === undefined ? null : (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={bookId}>
            {t("book")}
          </label>
          <Select
            onValueChange={(value) => bookChoice.choose(toAttitude(value))}
            value={bookChoice.attitude ?? ATTITUDE_SELECT.inherit}
          >
            <SelectTrigger className="w-full data-[size=default]:h-10" id={bookId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ATTITUDE_SELECT.inherit}>
                {globalChoice.attitude === null
                  ? t("inherit")
                  : t("inheritWith", { attitude: tAttitude(globalChoice.attitude) })}
              </SelectItem>
              {ATTITUDE_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {tAttitude(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </CharacterRailCard>
  );
}

function toAttitude(value: string): Nullable<CharacterAttitude> {
  return CharacterAttitudeSchema.safeParse(value).data ?? null;
}
