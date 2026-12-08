"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { RelationshipBookOption } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";
import type { RelationshipListView } from "./relationship-list-content";

import { RelationshipMapLink } from "./relationship-map-link";

type CharacterRelationshipGroupsHeaderProps = {
  bookOptions: readonly RelationshipBookOption[];
  onCreate?: () => void;
  relationshipCount: number;
  scope: CharacterRelationshipScope;
  totalCount: number;
  view: RelationshipListView;
};

export function CharacterRelationshipGroupsHeader({
  bookOptions,
  onCreate,
  relationshipCount,
  scope,
  totalCount,
  view,
}: CharacterRelationshipGroupsHeaderProps) {
  const t = useTranslations("relationships");

  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="font-heading text-lg text-ink sm:text-xl">{t("groups.heading")}</h2>
        <p
          aria-busy={view === "loading"}
          aria-live="polite"
          className={cn("text-sm text-muted-foreground", view !== "results" && "sr-only")}
          role="status"
        >
          {view === "loading" ? t("list.loading") : null}
          {view === "results"
            ? t("groups.summary", { characters: totalCount, relationships: relationshipCount })
            : null}
        </p>
      </div>
      {view === "emptyScope" ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <RelationshipMapLink
            bookOptions={bookOptions}
            characterId={scope.characterId}
            contextBookId={scope.contextBookId}
          />
          {onCreate === undefined ? null : (
            <Button onClick={onCreate} type="button">
              <UiIcon name="plus" size={16} />
              {t("toolbar.create")}
            </Button>
          )}
        </div>
      )}
    </header>
  );
}
