"use client";

import type { CharacterRelationshipGroupView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CHARACTER_GLOBAL_VIEW, getCharacterDetailsPath } from "@/features/characters";
import { Link } from "@/i18n/navigation";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { RelationshipGroupRow } from "./relationship-group-row";

type RelationshipGroupCardProps = {
  actions: RelationshipActions;
  group: CharacterRelationshipGroupView;
  onOpen: (relationshipId: string) => void;
  scope: CharacterRelationshipScope;
  showsActiveStatus: boolean;
};

export function RelationshipGroupCard({
  actions,
  group,
  onOpen,
  scope,
  showsActiveStatus,
}: RelationshipGroupCardProps) {
  const t = useTranslations("relationships.list");
  const headingId = useId();
  const { counterpart, relationships } = group;
  const profileHref = getCharacterDetailsPath(
    scope.contextBookId === null
      ? { characterId: counterpart.id, view: CHARACTER_GLOBAL_VIEW }
      : { bookId: scope.contextBookId, characterId: counterpart.id },
  );

  return (
    <article
      aria-labelledby={headingId}
      className="flex w-full min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
    >
      <header className="flex min-w-0 items-center gap-3">
        <h3 className="min-w-0 flex-1" id={headingId}>
          <Link
            className="flex min-w-0 items-center gap-3 rounded-md outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            href={profileHref}
          >
            <Avatar aria-hidden size="lg">
              {counterpart.avatar === null ? null : (
                <AvatarImage alt="" src={counterpart.avatar.urls.thumb} />
              )}
              <AvatarFallback>{counterpart.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 font-heading text-base font-medium wrap-anywhere">
              {counterpart.name}
            </span>
          </Link>
        </h3>
        {relationships.length > 1 ? (
          <span className="shrink-0 text-xs text-muted-foreground">
            {t("count", { count: relationships.length })}
          </span>
        ) : null}
      </header>
      <ul className="-mx-2 flex flex-col gap-1">
        {relationships.map((item) => (
          <RelationshipGroupRow
            actions={actions}
            counterpartName={counterpart.name}
            focusCharacterId={scope.characterId}
            item={item}
            key={item.relationship.id}
            onOpen={onOpen}
            showsActiveStatus={showsActiveStatus}
          />
        ))}
      </ul>
    </article>
  );
}
