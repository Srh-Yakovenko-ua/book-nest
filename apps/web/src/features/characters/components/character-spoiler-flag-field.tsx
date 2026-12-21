"use client";

import type { Control } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";

import { ActionRow } from "@/components/ui/action-row";
import { Switch } from "@/components/ui/switch";

import type { BookSpoilerFlag } from "../model/book-spoiler-flags";
import type { CharacterEditValues } from "../model/character-edit-form";

import { REVEAL_KEY_BY_SPOILER_FLAG, spoilerValuePresence } from "../model/book-spoiler-flags";

type CharacterSpoilerFlagFieldProps = {
  control: Control<CharacterEditValues>;
  flag: Exclude<BookSpoilerFlag, "personalImpressionIsSpoiler">;
};

export function CharacterSpoilerFlagField({ control, flag }: CharacterSpoilerFlagFieldProps) {
  const t = useTranslations("characters.spoiler");
  const tSpoilers = useTranslations("characters.spoilers");
  const hintId = useId();
  const book = useWatch({ control, name: "book" });
  const present = spoilerValuePresence(book)[flag];
  const field = REVEAL_KEY_BY_SPOILER_FLAG[flag];

  return (
    <Controller
      control={control}
      name={`book.${flag}`}
      render={({ field: flagField }) => (
        <div className="flex flex-col gap-0.5">
          <ActionRow
            className="px-0 py-1 [&_span]:whitespace-normal"
            title={t(`hide.${field}`)}
            trailing={(labelId) => (
              <Switch
                aria-describedby={hintId}
                aria-labelledby={labelId}
                checked={present && flagField.value}
                disabled={!present}
                onCheckedChange={flagField.onChange}
              />
            )}
          />
          <p className="text-xs text-muted-foreground" id={hintId}>
            {present ? tSpoilers(`hints.${field}`) : tSpoilers("emptyValueHint")}
          </p>
        </div>
      )}
    />
  );
}
