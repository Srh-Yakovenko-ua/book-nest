"use client";

import type { Nullable, ValueOf } from "@app/shared";
import type { Control } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Controller, useController, useWatch } from "react-hook-form";

import { UiIcon } from "@/components/icons";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { CharacterEditScope, CharacterEditValues } from "../model/character-edit-form";
import type { CharacterImageUpload } from "./character-image-field";

import { hasSpoilerValue } from "../model/book-spoiler-flags";
import { effectiveCharacterName } from "../model/character-edit-form";
import { isBookFieldMasked } from "../model/character-inheritance";
import { CharacterImageField } from "./character-image-field";
import { CharacterSpoilerField } from "./character-spoiler-field";
import { CharacterSpoilerFlagField } from "./character-spoiler-flag-field";

const BOOK_IMAGE_SOURCE = {
  book: "book",
  main: "main",
} as const;

type BookImageSource = ValueOf<typeof BOOK_IMAGE_SOURCE>;

type CharacterPortraitPanelProps = {
  avatarUrl: Nullable<string>;
  control: Control<CharacterEditValues>;
  isImagePending: boolean;
  maskedFields: readonly string[];
  onImagePendingChange: (isPending: boolean) => void;
  onImageUpload: (upload: CharacterImageUpload) => void;
  portraitUrl: Nullable<string>;
  scope: CharacterEditScope;
};

export function CharacterPortraitPanel({
  avatarUrl,
  control,
  isImagePending,
  maskedFields,
  onImagePendingChange,
  onImageUpload,
  portraitUrl,
  scope,
}: CharacterPortraitPanelProps) {
  const t = useTranslations("characters.edit");
  const tInheritance = useTranslations("characters.inheritance");
  const titleId = useId();
  const avatarTitleId = useId();
  const bookTitleId = useId();
  const globalName = useWatch({ control, name: "global.name" });
  const avatarMediaId = useWatch({ control, name: "global.avatarMediaId" });

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-card md:p-6"
    >
      <div className="flex items-center gap-2.5">
        <UiIcon className="text-primary" name="image" size={20} />
        <h2 className="font-heading text-xl leading-section font-semibold text-ink" id={titleId}>
          {t("imagesTitle")}
        </h2>
      </div>

      {scope === "global" ? (
        <div aria-labelledby={avatarTitleId} className="flex flex-col gap-3" role="group">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-sans text-base font-semibold text-ink" id={avatarTitleId}>
              {t("mainAvatar")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("mainAvatarHint")}</p>
          </div>
          <Controller
            control={control}
            name="global.avatarMediaId"
            render={({ field }) => (
              <CharacterImageField
                alt={globalName}
                fallbackText={globalName}
                onPendingChange={onImagePendingChange}
                onUpload={(upload) => {
                  onImageUpload(upload);
                  field.onChange(upload.mediaId);
                }}
                previewUrl={avatarUrl}
                reset={
                  field.value === null
                    ? undefined
                    : {
                        label: t("imageRemove"),
                        onReset: () => field.onChange(null),
                        tooltip: t("mainAvatarRemoveHint"),
                      }
                }
                uploadLabel={field.value === null ? t("imageAdd") : t("imageReplace")}
              />
            )}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <h3 className="font-sans text-base font-semibold text-ink" id={bookTitleId}>
            {t("portrait")}
          </h3>
          {isBookFieldMasked(maskedFields, "portrait") ? (
            <CharacterSpoilerField hidden label={tInheritance("bookOnly")}>
              {null}
            </CharacterSpoilerField>
          ) : (
            <BookImageSourceField
              control={control}
              hasMainAvatar={avatarMediaId !== null}
              isImagePending={isImagePending}
              labelledBy={bookTitleId}
              onImagePendingChange={onImagePendingChange}
              onImageUpload={onImageUpload}
              portraitUrl={portraitUrl}
            />
          )}
        </div>
      )}
    </section>
  );
}

function BookImageSourceField({
  control,
  hasMainAvatar,
  isImagePending,
  labelledBy,
  onImagePendingChange,
  onImageUpload,
  portraitUrl,
}: {
  control: Control<CharacterEditValues>;
  hasMainAvatar: boolean;
  isImagePending: boolean;
  labelledBy: string;
  onImagePendingChange: (isPending: boolean) => void;
  onImageUpload: (upload: CharacterImageUpload) => void;
  portraitUrl: Nullable<string>;
}) {
  const t = useTranslations("characters.edit");
  const idPrefix = useId();
  const globalName = useWatch({ control, name: "global.name" });
  const displayName = useWatch({ control, name: "book.displayName" });
  const name = effectiveCharacterName({ displayName, globalName });
  const { field } = useController({ control, name: "book.portraitMediaId" });
  const portraitSpoiler = useController({ control, name: "book.portraitIsSpoiler" });
  const [source, setSource] = useState<BookImageSource>(
    field.value === null ? BOOK_IMAGE_SOURCE.main : BOOK_IMAGE_SOURCE.book,
  );
  const [stashedPortraitId, setStashedPortraitId] = useState<Nullable<string>>(null);

  const options = [
    { label: t("portraitUseMain"), value: BOOK_IMAGE_SOURCE.main },
    { label: t("portraitUseBook"), value: BOOK_IMAGE_SOURCE.book },
  ];
  const activeHintId = `${idPrefix}-hint`;
  const activeHint = activeSourceHint();

  function activeSourceHint(): string {
    if (source === BOOK_IMAGE_SOURCE.book) return t("portraitBookOnlyHint");
    return hasMainAvatar ? t("mainAvatarInUse") : t("mainAvatarMissing");
  }

  function changePortrait(next: Nullable<string>) {
    field.onChange(next);
    if (!hasSpoilerValue.portraitIsSpoiler(next)) portraitSpoiler.field.onChange(false);
  }

  function chooseSource(next: BookImageSource) {
    setSource(next);
    if (next === BOOK_IMAGE_SOURCE.main) {
      setStashedPortraitId(field.value);
      changePortrait(null);
      return;
    }
    changePortrait(stashedPortraitId);
  }

  return (
    <>
      <RadioGroup
        aria-labelledby={labelledBy}
        className="gap-3"
        disabled={isImagePending}
        onValueChange={(value) => {
          if (isBookImageSource(value)) chooseSource(value);
        }}
        value={source}
      >
        {options.map((option) => (
          <div className="flex items-start gap-2.5" key={option.value}>
            <RadioGroupItem
              aria-describedby={option.value === source ? activeHintId : undefined}
              className="mt-0.5"
              id={`${idPrefix}-${option.value}`}
              value={option.value}
            />
            <div className="flex min-w-0 flex-col gap-1">
              <Label
                className="cursor-pointer leading-snug font-normal"
                htmlFor={`${idPrefix}-${option.value}`}
                id={`${idPrefix}-${option.value}-label`}
              >
                {option.label}
              </Label>
              {option.value === source ? (
                <p className="text-xs text-muted-foreground" id={activeHintId}>
                  {activeHint}
                </p>
              ) : null}
            </div>
          </div>
        ))}
      </RadioGroup>

      {source === BOOK_IMAGE_SOURCE.book ? (
        <div
          aria-labelledby={`${idPrefix}-${BOOK_IMAGE_SOURCE.book}-label`}
          className="flex flex-col gap-2 pl-6.5"
          role="group"
        >
          <CharacterImageField
            alt={name}
            fallbackText={name}
            onPendingChange={onImagePendingChange}
            onUpload={(upload) => {
              onImageUpload(upload);
              changePortrait(upload.mediaId);
            }}
            previewUrl={portraitUrl}
            uploadLabel={field.value === null ? t("imageAdd") : t("imageReplace")}
          />
          <CharacterSpoilerFlagField control={control} flag="portraitIsSpoiler" />
        </div>
      ) : null}
    </>
  );
}

function isBookImageSource(value: string): value is BookImageSource {
  return Object.values<string>(BOOK_IMAGE_SOURCE).includes(value);
}
