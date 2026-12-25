"use client";

import type { CharacterRelationshipGroupView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { getCharacterDetailsPath } from "@/features/characters";
import { Link } from "@/i18n/navigation";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { ownBookDetailsOf } from "../model/relationship-own-book-details";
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
  const profileHref =
    scope.contextBookId === null
      ? getCharacterDetailsPath({ characterId: counterpart.id })
      : getCharacterDetailsPath({
          bookId: scope.contextBookId,
          characterId: counterpart.id,
          tab: "books",
        });

  return (
    <article
      aria-labelledby={headingId}
      className="flex w-full min-w-0 flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 shadow-card"
    >
      <header className="group/profile relative -mx-2 flex min-w-0 items-center gap-3 px-2 py-1">
        <Avatar aria-hidden size="lg">
          {counterpart.avatar === null ? null : (
            <AvatarImage alt="" src={counterpart.avatar.urls.thumb} />
          )}
          <AvatarFallback>{counterpart.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3
            className="min-w-0 font-heading text-base leading-snug font-semibold wrap-anywhere text-ink sm:text-lg"
            id={headingId}
          >
            <Link
              className="transition-colors outline-none after:absolute after:inset-0 after:rounded-lg hover:text-primary focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
              href={profileHref}
            >
              {counterpart.name}
            </Link>
          </h3>
          {relationships.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              {t("count", { count: relationships.length })}
            </p>
          ) : null}
        </div>
        <UiIcon
          aria-hidden
          className="text-muted-foreground transition-colors group-hover/profile:text-primary"
          name="chevron-right"
          size={16}
        />
      </header>
      <Separator />
      <ul className="-mx-2 flex flex-col gap-0.5">
        {relationships.map((item) => (
          <RelationshipGroupRow
            actions={actions}
            counterpartName={counterpart.name}
            focusCharacterId={scope.characterId}
            item={item}
            key={item.relationship.id}
            onOpen={onOpen}
            ownBookDetails={ownBookDetailsOf({ contextBookId: scope.contextBookId, item })}
            showsActiveStatus={showsActiveStatus}
          />
        ))}
      </ul>
    </article>
  );
}
