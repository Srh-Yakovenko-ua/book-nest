"use client";

import type { BookCharacterView, CharacterDetailsView } from "@app/shared";

import { useTranslations } from "next-intl";
import Image from "next/image";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { FormSection } from "@/features/books";
import { useSpeciesLabel } from "@/features/species";

import {
  type BookOverrideField,
  type BookOverrideVisibility,
  bookOverrideVisibilityOf,
} from "../model/character-book-profile";
import { BOOK_CHARACTER_IMPORTANCE, explicitImportance } from "../model/character-options";
import {
  type CharacterRevealControl,
  isFieldHidden,
  revealPropsOf,
} from "../model/character-spoiler";
import {
  BookFirstAppearancePosition,
  BookNarratorField,
  BookRolesField,
  BookStatusField,
  BookTraitCell,
  hasFirstAppearancePosition,
  hasNarrator,
  hasRoles,
  hasStatus,
} from "./character-book-section";
import { CharacterPortraitPlaceholder } from "./character-portrait-placeholder";
import { CharacterSpoilerField } from "./character-spoiler-field";

type BookOverrideFieldProps = CharacterBookProfileCardProps & {
  visibility: Exclude<BookOverrideVisibility, "absent">;
};

type CharacterBookProfileCardProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  reveal: CharacterRevealControl;
};

const BOOK_PROFILE = {
  icon: "user",
  portraitSizes: "80px",
} as const;

export function CharacterBookProfileCard({
  appearance,
  character,
  reveal,
}: CharacterBookProfileCardProps) {
  const t = useTranslations("characters.page.hub.books.profile");
  const tEdit = useTranslations("characters.edit");
  const tImportance = useTranslations("characters.importance");
  const fieldProps = { appearance, character, reveal };
  const visibilityOf = (field: BookOverrideField) =>
    bookOverrideVisibilityOf({ appearance, character, field, revealed: reveal.isRevealed(field) });
  const nameVisibility = visibilityOf("displayName");
  const portraitVisibility = visibilityOf("portrait");
  const speciesVisibility = visibilityOf("speciesOverride");
  const importance = explicitImportance(appearance.importance);

  const fields = [
    importance === null ? null : (
      <BookTraitCell key="importance" label={tEdit("importance")}>
        <Badge variant={BOOK_CHARACTER_IMPORTANCE.badgeVariant[importance]}>
          {tImportance(importance)}
        </Badge>
      </BookTraitCell>
    ),
    hasStatus(appearance) ? (
      <BookStatusField appearance={appearance} key="status" reveal={reveal} />
    ) : null,
    appearance.isPovCharacter ? (
      <BookTraitCell key="perspective" label={t("perspective")}>
        <p>{t("povCharacter")}</p>
      </BookTraitCell>
    ) : null,
    hasRoles(appearance) ? (
      <BookRolesField appearance={appearance} key="roles" reveal={reveal} />
    ) : null,
    hasFirstAppearancePosition(appearance) ? (
      <BookFirstAppearancePosition appearance={appearance} key="firstAppearance" />
    ) : null,
    nameVisibility === "absent" ? null : (
      <BookNameField {...fieldProps} key="displayName" visibility={nameVisibility} />
    ),
    speciesVisibility === "absent" ? null : (
      <BookSpeciesField {...fieldProps} key="speciesOverride" visibility={speciesVisibility} />
    ),
    portraitVisibility === "absent" ? null : (
      <BookPortraitField {...fieldProps} key="portrait" visibility={portraitVisibility} />
    ),
    hasNarrator(appearance) ? (
      <div className="@sm:col-span-2" key="narrator">
        <BookNarratorField appearance={appearance} reveal={reveal} />
      </div>
    ) : null,
  ].filter((field) => field !== null);

  if (fields.length === 0) {
    return (
      <FormSection icon={BOOK_PROFILE.icon} title={t("title")}>
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium text-foreground">{t("emptyTitle")}</p>
          <p className="text-muted-foreground">{t("emptyHint")}</p>
        </div>
      </FormSection>
    );
  }

  return (
    <FormSection className="@container" icon={BOOK_PROFILE.icon} title={t("title")}>
      <div className="grid gap-x-6 gap-y-4 @sm:grid-cols-2">{fields}</div>
    </FormSection>
  );
}

function BookNameField({ appearance, character, reveal, visibility }: BookOverrideFieldProps) {
  const t = useTranslations("characters.page.hub.books.profile");
  const tSpoilers = useTranslations("characters.spoilers");
  const bookName = visibility === "hidden" ? null : appearance.displayName;

  return (
    <CharacterSpoilerField
      hidden={visibility === "hidden"}
      label={tSpoilers("displayName")}
      reveal={revealPropsOf(reveal, "displayName")}
    >
      {bookName === null ? null : (
        <>
          <p className="font-medium break-words">{bookName}</p>
          {bookName === character.name ? null : (
            <p className="break-words text-muted-foreground">
              {t("generalName", { name: character.name })}
            </p>
          )}
        </>
      )}
    </CharacterSpoilerField>
  );
}

function BookPortraitField({ appearance, character, reveal, visibility }: BookOverrideFieldProps) {
  const tSpoilers = useTranslations("characters.spoilers");
  const portrait = appearance.portrait;

  return (
    <CharacterSpoilerField
      hidden={visibility === "hidden"}
      label={tSpoilers("portrait")}
      placeholder={<MaskedPortrait safeName={character.name} />}
      reveal={revealPropsOf(reveal, "portrait")}
    >
      {portrait === null ? null : (
        <div className="relative aspect-3/4 w-20 overflow-hidden rounded-lg bg-accent shadow-detail-cover">
          <Image
            alt={portraitAltOf({ appearance, character })}
            className="object-cover"
            fill
            sizes={BOOK_PROFILE.portraitSizes}
            src={portrait.urls.card}
            unoptimized
          />
        </div>
      )}
    </CharacterSpoilerField>
  );
}

function BookSpeciesField({ appearance, reveal, visibility }: BookOverrideFieldProps) {
  const t = useTranslations("characters.page");
  const speciesLabel = useSpeciesLabel();

  return (
    <CharacterSpoilerField
      hidden={visibility === "hidden"}
      label={t("speciesOverride")}
      reveal={revealPropsOf(reveal, "speciesOverride")}
    >
      {speciesLabel(appearance.speciesOverride)}
    </CharacterSpoilerField>
  );
}

function MaskedPortrait({ safeName }: { safeName: string }) {
  const initial = safeName.trim().charAt(0).toUpperCase();

  return (
    <span
      aria-hidden
      className="relative aspect-3/4 w-20 shrink-0 overflow-hidden rounded-lg bg-accent"
    >
      <CharacterPortraitPlaceholder sizes={BOOK_PROFILE.portraitSizes}>
        {initial.length === 0 ? (
          <UiIcon name="user-round" size={24} />
        ) : (
          <span className="font-heading text-2xl leading-none font-semibold">{initial}</span>
        )}
      </CharacterPortraitPlaceholder>
    </span>
  );
}

function portraitAltOf({
  appearance,
  character,
}: Pick<CharacterBookProfileCardProps, "appearance" | "character">): string {
  const nameHidden = isFieldHidden(appearance.hiddenFields, "displayName");
  return (nameHidden ? null : appearance.displayName) ?? character.name;
}
