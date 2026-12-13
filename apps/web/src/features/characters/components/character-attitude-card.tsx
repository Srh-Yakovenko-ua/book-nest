"use client";

import type {
  BookCharacterView,
  CharacterAttitude,
  CharacterDetailsView,
  Nullable,
} from "@app/shared";
import type { ReactNode } from "react";

import { CharacterAttitudeSchema } from "@app/shared";
import { isBefore, parseISO } from "date-fns";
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
import { FormSection } from "@/features/books";

import { useUpdateBookCharacter } from "../api/use-update-book-character";
import { useUpdateCharacter } from "../api/use-update-character";
import { ATTITUDE_OPTIONS } from "../model/character-options";
import { useLatestAttitudeSave } from "../model/use-latest-attitude-save";
import { CharacterRailCard } from "./character-rail-card";

type AttitudeChoice = {
  attitude: Nullable<CharacterAttitude>;
  choose: (attitude: Nullable<CharacterAttitude>) => void;
  locked: boolean;
};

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
  character: CharacterDetailsView;
};

type CharacterBookAttitudeCardProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
};

const ATTITUDE_SELECT = {
  inherit: "inherit",
  unset: "",
} as const;

export function CharacterAttitudeCard({ character }: CharacterAttitudeCardProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const globalChoice = useGlobalAttitudeChoice(character);

  return (
    <CharacterRailCard title={t("title")}>
      <GlobalAttitudeField choice={globalChoice} />
    </CharacterRailCard>
  );
}

export function CharacterBookAttitudeCard({
  appearance,
  character,
}: CharacterBookAttitudeCardProps) {
  const t = useTranslations("characters.page.hub.attitude");
  const tAttitude = useTranslations("characters.attitude");
  const bookSelectId = useId();
  const bookHintId = useId();
  const globalChoice = useGlobalAttitudeChoice(character);
  const bookChoice = useBookAttitudeChoice({ appearance, character });

  function effectiveAttitudeHint(): string {
    if (bookChoice.attitude !== null) {
      return t("overrideCurrent", { attitude: tAttitude(bookChoice.attitude) });
    }
    return globalChoice.attitude === null
      ? t("inheritedUnset")
      : t("inheritedCurrent", { attitude: tAttitude(globalChoice.attitude) });
  }

  return (
    <FormSection className="@container" icon="heart" title={t("title")}>
      <div className="grid gap-x-6 gap-y-5 @md:grid-cols-2">
        <GlobalAttitudeField choice={globalChoice} hint={t("globalHint")} />
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-muted-foreground" htmlFor={bookSelectId}>
            {t("book")}
          </label>
          <AttitudeSelect
            describedBy={bookHintId}
            id={bookSelectId}
            locked={bookChoice.locked}
            onChoose={(value) => bookChoice.choose(toAttitude(value))}
            value={bookChoice.attitude ?? ATTITUDE_SELECT.inherit}
          >
            <SelectItem value={ATTITUDE_SELECT.inherit}>{t("inherit")}</SelectItem>
            <AttitudeItems />
          </AttitudeSelect>
          <p aria-live="polite" className="text-xs text-muted-foreground" id={bookHintId}>
            {effectiveAttitudeHint()}
          </p>
        </div>
      </div>
    </FormSection>
  );
}

function AttitudeItems() {
  const tAttitude = useTranslations("characters.attitude");

  return ATTITUDE_OPTIONS.map((option) => (
    <SelectItem key={option} value={option}>
      {tAttitude(option)}
    </SelectItem>
  ));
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

function GlobalAttitudeField({ choice, hint }: { choice: AttitudeChoice; hint?: string }) {
  const t = useTranslations("characters.page.hub.attitude");
  const tCommon = useTranslations("common");
  const tEdit = useTranslations("characters.edit");
  const selectId = useId();
  const hintId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground" htmlFor={selectId}>
        {t("global")}
      </label>
      <AttitudeSelect
        clear={{ label: tCommon("clear"), onClear: () => choice.choose(null) }}
        describedBy={hint === undefined ? undefined : hintId}
        id={selectId}
        locked={choice.locked}
        onChoose={(value) => choice.choose(toAttitude(value))}
        placeholder={tEdit("attitudePlaceholder")}
        value={choice.attitude ?? ATTITUDE_SELECT.unset}
      >
        <AttitudeItems />
      </AttitudeSelect>
      {hint === undefined ? null : (
        <p className="text-xs text-muted-foreground" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}

function toAttitude(value: string): Nullable<CharacterAttitude> {
  return CharacterAttitudeSchema.safeParse(value).data ?? null;
}

function useBookAttitudeChoice({
  appearance,
  character,
}: CharacterBookAttitudeCardProps): AttitudeChoice {
  const tToast = useTranslations("characters.toast");
  const updateBookCharacter = useUpdateBookCharacter();
  const savedAppearance = updateBookCharacter.data?.appearances.find(
    (entry) => entry.bookId === appearance.bookId,
  );
  const savedBookAttitude =
    savedAppearance === undefined ? appearance.attitude : savedAppearance.attitude;

  async function saveBookAttitude(attitude: Nullable<CharacterAttitude>) {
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

  const bookChoice = useLatestAttitudeSave({ save: saveBookAttitude, saved: savedBookAttitude });

  return { ...bookChoice, locked: updateBookCharacter.isPending };
}

function useGlobalAttitudeChoice(character: CharacterDetailsView): AttitudeChoice {
  const tToast = useTranslations("characters.toast");
  const updateCharacter = useUpdateCharacter();
  const savedCharacter =
    updateCharacter.data === undefined ||
    isBefore(parseISO(updateCharacter.data.updatedAt), parseISO(character.updatedAt))
      ? character
      : updateCharacter.data;
  const savedGlobalAttitude = savedCharacter.globalAttitude;

  async function saveGlobalAttitude(globalAttitude: Nullable<CharacterAttitude>) {
    try {
      await updateCharacter.mutateAsync({ characterId: character.id, input: { globalAttitude } });
    } catch {
      toast.error(tToast("updateError"));
    }
  }

  const globalChoice = useLatestAttitudeSave({
    save: saveGlobalAttitude,
    saved: savedGlobalAttitude,
  });

  return { ...globalChoice, locked: updateCharacter.isPending };
}
