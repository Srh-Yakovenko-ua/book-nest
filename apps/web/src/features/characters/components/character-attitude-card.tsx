"use client";

import type {
  BookCharacterView,
  CharacterAttitude,
  CharacterDetailsView,
  Nullable,
} from "@app/shared";
import type { ReactNode } from "react";

import { CharacterAttitudeSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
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

type AttitudeSelectProps = {
  children: ReactNode;
  clear?: { label: string; onClear: () => void };
  describedBy?: string;
  id: string;
  locked: boolean;
  onChoose: (value: string) => void;
  placeholder?: string;
  value: string;
};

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
  const inheritedHintId = useId();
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
  const attitudeOptions = ATTITUDE_OPTIONS.map((option) => (
    <SelectItem key={option} value={option}>
      {tAttitude(option)}
    </SelectItem>
  ));

  return (
    <CharacterRailCard title={t("title")}>
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium text-muted-foreground" htmlFor={globalId}>
          {t("global")}
        </label>
        <AttitudeSelect
          clear={{ label: tCommon("clear"), onClear: () => globalChoice.choose(null) }}
          id={globalId}
          locked={updateCharacter.isPending}
          onChoose={(value) => globalChoice.choose(toAttitude(value))}
          placeholder={tEdit("attitudePlaceholder")}
          value={globalChoice.attitude ?? ATTITUDE_SELECT.unset}
        >
          {attitudeOptions}
        </AttitudeSelect>
      </div>

      {appearance === undefined ? null : (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={bookId}>
            {t("book")}
          </label>
          <AttitudeSelect
            describedBy={bookChoice.attitude === null ? inheritedHintId : undefined}
            id={bookId}
            locked={updateBookCharacter.isPending}
            onChoose={(value) => bookChoice.choose(toAttitude(value))}
            value={bookChoice.attitude ?? ATTITUDE_SELECT.inherit}
          >
            <SelectItem value={ATTITUDE_SELECT.inherit}>{t("inherit")}</SelectItem>
            {attitudeOptions}
          </AttitudeSelect>
          {bookChoice.attitude === null ? (
            <p className="text-xs text-muted-foreground" id={inheritedHintId}>
              {globalChoice.attitude === null
                ? t("inheritedUnset")
                : t("inheritedCurrent", { attitude: tAttitude(globalChoice.attitude) })}
            </p>
          ) : null}
        </div>
      )}
    </CharacterRailCard>
  );
}

function AttitudeSelect({
  children,
  clear,
  describedBy,
  id,
  locked,
  onChoose,
  placeholder,
  value,
}: AttitudeSelectProps) {
  const [open, setOpen] = useState(false);

  return (
    <Select
      onOpenChange={(next) => setOpen(next && !locked)}
      onValueChange={(next) => {
        if (!locked) onChoose(next);
      }}
      open={open && !locked}
      value={value}
    >
      <SelectTrigger
        aria-busy={locked || undefined}
        aria-describedby={describedBy}
        aria-disabled={locked || undefined}
        className="w-full aria-disabled:cursor-progress aria-disabled:opacity-60 data-[size=default]:h-10"
        id={id}
        {...(clear === undefined
          ? {}
          : { clearLabel: clear.label, isClearable: true, onClear: clear.onClear })}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}

function toAttitude(value: string): Nullable<CharacterAttitude> {
  return CharacterAttitudeSchema.safeParse(value).data ?? null;
}
