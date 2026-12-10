"use client";

import type {
  BookCharacterView,
  CharacterDetailsView,
  CharacterRevealFieldKey,
  MediaView,
  Nullable,
} from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { useUpdateCharacter } from "../api/use-update-character";
import { heroDescriptionOf } from "../model/character-hero-description";
import { explicitImportance } from "../model/character-options";
import {
  type CharacterRevealControl,
  isFieldHidden,
  REVEAL_FOCUS_TARGET,
  revealFocusTarget,
} from "../model/character-spoiler";
import { CharacterClampedText } from "./character-clamped-text";
import { CharacterDetailsActionsMenu } from "./character-details-actions-menu";
import { CharacterPortraitPlaceholder } from "./character-portrait-placeholder";
import { CharacterSpoilerField } from "./character-spoiler-field";

type CharacterDetailsHeroProps = {
  appearance: BookCharacterView | undefined;
  character: CharacterDetailsView;
  editHref: string;
  reveal: CharacterRevealControl;
  stats: ReactNode;
};

type HeroRevealField = Extract<CharacterRevealFieldKey, "displayName" | "portrait">;

const HERO_REVEAL_FIELDS: readonly HeroRevealField[] = ["displayName", "portrait"];

const HERO_LAYOUT = {
  descriptionLines: 3,
  portraitSizes: "(min-width: 640px) 128px, 96px",
  withDescription:
    "[grid-template-areas:'portrait_headline''actions_actions''description_description''stats_stats'] @xl:grid-rows-[auto_auto_1fr] @xl:[grid-template-areas:'portrait_headline_actions''portrait_description_description''portrait_stats_stats']",
  withoutDescription:
    "[grid-template-areas:'portrait_headline''actions_actions''stats_stats'] @xl:grid-rows-[auto_1fr] @xl:[grid-template-areas:'portrait_headline_actions''portrait_stats_stats']",
} as const;

export function CharacterDetailsHero({
  appearance,
  character,
  editHref,
  reveal,
  stats,
}: CharacterDetailsHeroProps) {
  const t = useTranslations("characters.page");
  const tCard = useTranslations("characters.card");
  const tImportance = useTranslations("characters.importance");
  const tSpoilers = useTranslations("characters.spoilers");
  const tToast = useTranslations("characters.toast");
  const updateCharacter = useUpdateCharacter();

  const title = appearance?.displayName ?? character.name;
  const description = heroDescriptionOf({
    appearance,
    character,
    isBookDescriptionRevealed: reveal.isRevealed("description"),
  });
  const importance = appearance === undefined ? null : explicitImportance(appearance.importance);
  const isPov = appearance?.isPovCharacter === true;
  const pendingFavorite = updateCharacter.isPending
    ? updateCharacter.variables.input.isFavorite
    : undefined;
  const isFavorite = pendingFavorite ?? character.isFavorite;
  const hiddenHeroFields =
    appearance === undefined
      ? []
      : HERO_REVEAL_FIELDS.filter((field) => isFieldHidden(appearance.hiddenFields, field));

  function toggleFavorite() {
    updateCharacter.mutate(
      { characterId: character.id, input: { isFavorite: !isFavorite } },
      { onError: () => toast.error(tToast("updateError")) },
    );
  }

  return (
    <section className="@container relative overflow-hidden rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-detail-block sm:p-6">
      <div
        className={cn(
          "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 sm:gap-x-6 @xl:grid-cols-[auto_minmax(0,1fr)_auto]",
          description === null ? HERO_LAYOUT.withoutDescription : HERO_LAYOUT.withDescription,
        )}
      >
        <div className="w-24 [grid-area:portrait] sm:w-32">
          <HeroPortrait portrait={appearance?.portrait ?? character.avatar} title={title} />
        </div>

        <div className="flex min-w-0 flex-col gap-3 [grid-area:headline]">
          <div className="flex min-w-0 flex-col gap-1.5">
            {importance === null && !isPov ? null : (
              <div className="flex flex-wrap items-center gap-1.5">
                {importance === null ? null : (
                  <Badge variant="primary">{tImportance(importance)}</Badge>
                )}
                {isPov ? (
                  <Badge variant="info">
                    <UiIcon name="eye" size={12} />
                    {t("pov")}
                  </Badge>
                ) : null}
              </div>
            )}
            <h1
              className={cn(
                "min-w-0 self-start rounded-lg font-heading text-2xl leading-tight font-semibold tracking-tight break-words text-ink sm:text-3xl",
                REVEAL_FOCUS_TARGET.focusClassName,
              )}
              {...revealFocusTarget("displayName")}
            >
              {title}
            </h1>
            {title === character.name ? null : (
              <p className="text-sm break-words text-muted-foreground">{character.name}</p>
            )}
          </div>

          {hiddenHeroFields.length === 0 ? null : (
            <div className="grid gap-3 sm:grid-cols-2">
              {hiddenHeroFields.map((field) => (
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
        </div>

        <div className="flex items-center gap-2 [grid-area:actions]">
          <Button asChild className="max-sm:h-10" variant="outline">
            <Link href={editHref}>
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Link>
          </Button>
          <Button
            aria-label={isFavorite ? tCard("unfavorite") : tCard("favorite")}
            aria-pressed={isFavorite}
            className={cn(
              "rounded-lg border-[1.5px] transition-all duration-[180ms] ease-out max-sm:size-10",
              isFavorite
                ? "border-brand bg-brand text-white shadow-btn hover:border-primary-hover hover:bg-primary-hover hover:text-white dark:hover:bg-primary-hover [&_svg]:animate-[heart-pop_320ms_ease]"
                : "border-border bg-card text-muted-foreground hover:border-brand hover:bg-accent hover:text-brand dark:hover:bg-accent",
            )}
            disabled={updateCharacter.isPending}
            onClick={toggleFavorite}
            size="icon"
            variant="ghost"
          >
            <UiIcon name={isFavorite ? "heart-fill" : "heart"} size={18} />
          </Button>
          <CharacterDetailsActionsMenu
            characterId={character.id}
            className="max-sm:size-10"
            contextBookId={appearance?.bookId ?? null}
          />
        </div>

        {description === null ? null : (
          <div className="flex min-w-0 flex-col gap-1 [grid-area:description]">
            {description.kind === "book" ? (
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t("hub.inThisBook")}
              </span>
            ) : null}
            <CharacterClampedText
              collapsedLines={HERO_LAYOUT.descriptionLines}
              text={description.text}
            />
          </div>
        )}

        <div className="min-w-0 [grid-area:stats]">{stats}</div>
      </div>
    </section>
  );
}

function HeroPortrait({ portrait, title }: { portrait: Nullable<MediaView>; title: string }) {
  const initial = title.trim().charAt(0).toUpperCase();

  return (
    <div
      className={cn(
        "relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-accent shadow-detail-cover",
        REVEAL_FOCUS_TARGET.focusClassName,
      )}
      {...revealFocusTarget("portrait")}
    >
      {portrait === null ? (
        <CharacterPortraitPlaceholder sizes={HERO_LAYOUT.portraitSizes}>
          {initial.length === 0 ? (
            <UiIcon name="user-round" size={36} />
          ) : (
            <span className="font-heading text-3xl leading-none font-semibold sm:text-4xl">
              {initial}
            </span>
          )}
        </CharacterPortraitPlaceholder>
      ) : (
        <Image
          alt={title}
          className="object-cover"
          fill
          sizes={HERO_LAYOUT.portraitSizes}
          src={portrait.urls.card}
          unoptimized
        />
      )}
    </div>
  );
}
