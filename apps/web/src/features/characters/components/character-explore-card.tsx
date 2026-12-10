"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { GitFork, Network } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  getCharacterFamilyTreePath,
  getCharacterGraphWorkspacePath,
} from "@/features/character-relationships";
import { Link } from "@/i18n/navigation";

import { CharacterRailCard } from "./character-rail-card";

type CharacterExploreCardProps = {
  bookId: Nullable<string>;
  characterId: string;
  onChooseBook: Nullable<() => void>;
};

type ExploreLinkProps = {
  description: string;
  href: string;
  icon: LucideIcon;
  label: string;
};

export function CharacterExploreCard({
  bookId,
  characterId,
  onChooseBook,
}: CharacterExploreCardProps) {
  const t = useTranslations("characters.page.hub.explore");
  const tViews = useTranslations("relationships.workspace.views");

  if (bookId === null && onChooseBook === null) return null;

  return (
    <CharacterRailCard title={t("title")}>
      {bookId === null ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">{t("chooseBook")}</p>
          {onChooseBook === null ? null : (
            <Button onClick={onChooseBook} size="sm" variant="secondary">
              <UiIcon name="book" size={14} />
              {t("chooseBookAction")}
            </Button>
          )}
        </div>
      ) : (
        <ul className="-mx-2 flex flex-col gap-1">
          <ExploreLink
            description={t("personHint")}
            href={getCharacterGraphWorkspacePath({ bookId, characterId })}
            icon={Network}
            label={tViews("person")}
          />
          <ExploreLink
            description={t("treeHint")}
            href={getCharacterFamilyTreePath({ bookId, characterId })}
            icon={GitFork}
            label={tViews("tree")}
          />
        </ul>
      )}
    </CharacterRailCard>
  );
}

function ExploreLink({ description, href, icon: Icon, label }: ExploreLinkProps) {
  return (
    <li>
      <Link
        className="group/explore flex min-h-11 items-center gap-3 rounded-lg p-2 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        href={href}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-brand transition-colors group-hover/explore:bg-card">
          <Icon aria-hidden className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm leading-snug font-medium break-words text-foreground">
            {label}
          </span>
          <span className="text-xs leading-snug break-words text-muted-foreground transition-colors group-hover/explore:text-foreground">
            {description}
          </span>
        </span>
        <UiIcon
          className="shrink-0 text-muted-foreground transition group-hover/explore:translate-x-0.5 group-hover/explore:text-foreground motion-reduce:transition-none"
          name="chevron-right"
          size={16}
        />
      </Link>
    </li>
  );
}
