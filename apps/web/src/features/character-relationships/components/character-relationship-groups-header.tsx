"use client";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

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
    <DetailSectionHeader
      actions={
        view === "emptyScope" ? null : (
          <>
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
          </>
        )
      }
      description={
        <p
          aria-busy={view === "loading"}
          aria-live="polite"
          className={view === "results" ? undefined : "sr-only"}
          role="status"
        >
          {view === "loading" ? t("list.loading") : null}
          {view === "results"
            ? t("groups.summary", { characters: totalCount, relationships: relationshipCount })
            : null}
        </p>
      }
      title={t("groups.heading")}
    />
  );
}
