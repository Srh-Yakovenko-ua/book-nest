"use client";

import type { CharacterDetailsView, MediaView, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useUpdateCharacter } from "../api/use-update-character";
import { heroDescriptionOf } from "../model/character-hero-description";
import { CharacterClampedText } from "./character-clamped-text";
import { CharacterDetailsActionsMenu } from "./character-details-actions-menu";
import { CharacterPortraitPlaceholder } from "./character-portrait-placeholder";

type CharacterDetailsHeroProps = {
  character: CharacterDetailsView;
  editHref: string;
  stats: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
};

const HERO_LAYOUT = {
  descriptionLines: 3,
  portraitSizes: "(min-width: 640px) 128px, 96px",
  withDescription:
    "[grid-template-areas:'portrait_headline''actions_actions''description_description''stats_stats'] @xl:grid-rows-[auto_auto_1fr] @xl:[grid-template-areas:'portrait_headline_actions''portrait_description_description''portrait_stats_stats']",
  withoutDescription:
    "[grid-template-areas:'portrait_headline''actions_actions''stats_stats'] @xl:grid-rows-[auto_1fr] @xl:[grid-template-areas:'portrait_headline_actions''portrait_stats_stats']",
} as const;

export function CharacterDetailsHero({
  character,
  editHref,
  stats,
  titleRef,
}: CharacterDetailsHeroProps) {
  const tCard = useTranslations("characters.card");
  const tToast = useTranslations("characters.toast");
  const updateCharacter = useUpdateCharacter();

  const description = heroDescriptionOf(character);
  const pendingFavorite = updateCharacter.isPending
    ? updateCharacter.variables.input.isFavorite
    : undefined;
  const isFavorite = pendingFavorite ?? character.isFavorite;

  function toggleFavorite() {
    updateCharacter.mutate(
      { characterId: character.id, input: { isFavorite: !isFavorite } },
      { onError: () => toast.error(tToast("favoriteError")) },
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
          <HeroPortrait portrait={character.avatar} title={character.name} />
        </div>

        <div className="flex min-w-0 flex-col gap-3 [grid-area:headline]">
          <h1
            className="min-w-0 self-start rounded-md font-heading text-2xl leading-tight font-semibold tracking-tight break-words text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-3xl"
            ref={titleRef}
            tabIndex={-1}
          >
            {character.name}
          </h1>
        </div>

        <div className="flex items-center gap-2 touch-group-1 [grid-area:actions]">
          <Button
            aria-label={isFavorite ? tCard("unfavorite") : tCard("favorite")}
            aria-pressed={isFavorite}
            className={cn(
              "max-sm:touch-target",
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
            className="max-sm:size-10"
            editHref={editHref}
            target={{ characterId: character.id, name: character.name }}
          />
        </div>

        {description === null ? null : (
          <div className="min-w-0 [grid-area:description]">
            <CharacterClampedText
              collapsedLines={HERO_LAYOUT.descriptionLines}
              text={description}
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
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-accent shadow-detail-cover">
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
