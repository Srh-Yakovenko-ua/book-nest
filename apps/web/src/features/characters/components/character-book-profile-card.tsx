"use client";

import type {
  BookCharacterView,
  CharacterDetailsView,
  CharacterRevealFieldKey,
  MediaView,
  Nullable,
} from "@app/shared";

import { useTranslations } from "next-intl";
import Image from "next/image";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { FormSection } from "@/features/books";
import { useSpeciesLabel } from "@/features/species";
import { cn } from "@/lib/utils";

import { explicitImportance } from "../model/character-options";
import {
  type CharacterRevealControl,
  isFieldHidden,
  REVEAL_FOCUS_TARGET,
  revealFocusTarget,
} from "../model/character-spoiler";
import {
  BookBasicsFields,
  BookFirstAppearancePosition,
  BookNarratorField,
  hasBookBasics,
  hasFirstAppearancePosition,
  hasNarrator,
} from "./character-book-section";
import { CharacterPortraitPlaceholder } from "./character-portrait-placeholder";
import { CharacterSpoilerField } from "./character-spoiler-field";

type CharacterBookProfileCardProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  reveal: CharacterRevealControl;
};

type OverrideRevealField = Extract<CharacterRevealFieldKey, "displayName" | "portrait">;

const BOOK_PROFILE = {
  overrideFields: ["displayName", "portrait"] satisfies readonly OverrideRevealField[],
  portraitSizes: "80px",
} as const;

export function CharacterBookProfileCard({
  appearance,
  character,
  reveal,
}: CharacterBookProfileCardProps) {
  const t = useTranslations("characters.page");
  const tBooks = useTranslations("characters.page.hub.books.profile");
  const tImportance = useTranslations("characters.importance");
  const tSpoilers = useTranslations("characters.spoilers");
  const speciesLabel = useSpeciesLabel();

  const hiddenOverrides = BOOK_PROFILE.overrideFields.filter((field) =>
    isFieldHidden(appearance.hiddenFields, field),
  );
  const bookName = isFieldHidden(appearance.hiddenFields, "displayName")
    ? null
    : appearance.displayName;
  const title = bookName ?? character.name;
  const portrait =
    (isFieldHidden(appearance.hiddenFields, "portrait") ? null : appearance.portrait) ??
    character.avatar;
  const inheritedSpecies =
    appearance.speciesOverride === null &&
    !isFieldHidden(appearance.hiddenFields, "speciesOverride")
      ? speciesLabel(character.species)
      : null;
  const importance = explicitImportance(appearance.importance);

  return (
    <FormSection icon="user" title={tBooks("title")}>
      <div className="flex gap-4">
        <div
          className={cn(
            "relative aspect-3/4 w-20 shrink-0 overflow-hidden rounded-lg bg-accent shadow-detail-cover",
            REVEAL_FOCUS_TARGET.focusClassName,
          )}
          {...revealFocusTarget("portrait")}
        >
          <BookProfilePortrait portrait={portrait} title={title} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {importance === null && !appearance.isPovCharacter ? null : (
            <div className="flex flex-wrap items-center gap-1.5">
              {importance === null ? null : (
                <Badge variant="primary">{tImportance(importance)}</Badge>
              )}
              {appearance.isPovCharacter ? (
                <Badge variant="info">
                  <UiIcon name="eye" size={12} />
                  {t("pov")}
                </Badge>
              ) : null}
            </div>
          )}
          <p
            className={cn(
              "self-start rounded-lg font-heading text-xl leading-tight font-semibold break-words text-ink",
              REVEAL_FOCUS_TARGET.focusClassName,
            )}
            {...revealFocusTarget("displayName")}
          >
            {title}
          </p>
          <BookNameCaption
            bookName={bookName}
            character={character}
            displayNameHidden={hiddenOverrides.includes("displayName")}
          />
          {inheritedSpecies === null ? null : (
            <p className="text-sm break-words text-muted-foreground">
              {tBooks("inheritedSpecies", { species: inheritedSpecies })}
            </p>
          )}
        </div>
      </div>

      {hiddenOverrides.length === 0 ? null : (
        <div className="grid gap-3 sm:grid-cols-2">
          {hiddenOverrides.map((field) => (
            <CharacterSpoilerField
              hidden
              key={field}
              label={tSpoilers(field)}
              reveal={{
                field,
                onReveal: () => void reveal.onReveal(field),
                pending: reveal.pending === field,
              }}
            >
              {null}
            </CharacterSpoilerField>
          ))}
        </div>
      )}

      {hasBookBasics(appearance) ? (
        <BookBasicsFields appearance={appearance} reveal={reveal} />
      ) : null}
      {hasFirstAppearancePosition(appearance) ? (
        <BookFirstAppearancePosition appearance={appearance} />
      ) : null}
      {hasNarrator(appearance) ? (
        <BookNarratorField appearance={appearance} reveal={reveal} />
      ) : null}
    </FormSection>
  );
}

function BookNameCaption({
  bookName,
  character,
  displayNameHidden,
}: {
  bookName: Nullable<string>;
  character: CharacterDetailsView;
  displayNameHidden: boolean;
}) {
  const t = useTranslations("characters.page.hub.books.profile");
  const className = "text-sm break-words text-muted-foreground";

  if (bookName !== null && bookName !== character.name) {
    return <p className={className}>{t("generalName", { name: character.name })}</p>;
  }
  if (displayNameHidden) return null;
  return <p className={className}>{t("inheritedName")}</p>;
}

function BookProfilePortrait({
  portrait,
  title,
}: {
  portrait: Nullable<MediaView>;
  title: string;
}) {
  const initial = title.trim().charAt(0).toUpperCase();

  if (portrait === null) {
    return (
      <CharacterPortraitPlaceholder sizes={BOOK_PROFILE.portraitSizes}>
        {initial.length === 0 ? (
          <UiIcon name="user-round" size={24} />
        ) : (
          <span className="font-heading text-2xl leading-none font-semibold">{initial}</span>
        )}
      </CharacterPortraitPlaceholder>
    );
  }

  return (
    <Image
      alt={title}
      className="object-cover"
      fill
      sizes={BOOK_PROFILE.portraitSizes}
      src={portrait.urls.card}
      unoptimized
    />
  );
}
