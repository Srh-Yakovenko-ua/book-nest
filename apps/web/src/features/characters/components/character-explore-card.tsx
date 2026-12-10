"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { UiIconName } from "@/components/icons";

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
        <ul className="-mx-2 flex flex-col">
          <ExploreLink
            href={getCharacterGraphWorkspacePath({ bookId, characterId })}
            icon="share"
            label={tViews("person")}
          />
          <ExploreLink
            href={getCharacterFamilyTreePath({ bookId, characterId })}
            icon="users-round"
            label={tViews("tree")}
          />
        </ul>
      )}
    </CharacterRailCard>
  );
}

function ExploreLink({ href, icon, label }: { href: string; icon: UiIconName; label: string }) {
  return (
    <li>
      <Link
        className="flex min-h-11 items-center gap-2.5 rounded-md px-2 py-2 text-sm font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-0"
        href={href}
      >
        <UiIcon className="shrink-0 text-brand" name={icon} size={16} />
        <span className="min-w-0 flex-1 break-words">{label}</span>
        <UiIcon className="shrink-0 text-muted-foreground" name="chevron-right" size={14} />
      </Link>
    </li>
  );
}
