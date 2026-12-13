"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";

import type { RelationshipGroupsEmptyTitles } from "../model/use-relationship-groups-empty-titles";
import type { RelationshipListView } from "./relationship-list-content";

type CharacterRelationshipGroupsHeaderProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  emptyTitles: RelationshipGroupsEmptyTitles;
  onCreate?: () => void;
  relationshipCount: number;
  totalCount: number;
  view: RelationshipListView;
};

export function CharacterRelationshipGroupsHeader({
  addButtonRef,
  emptyTitles,
  onCreate,
  relationshipCount,
  totalCount,
  view,
}: CharacterRelationshipGroupsHeaderProps) {
  const t = useTranslations("relationships");

  function announcement(): Nullable<string> {
    switch (view) {
      case "emptyScope":
      case "noResults":
        return emptyTitles[view];
      case "error":
        return null;
      case "loading":
        return t("list.loading");
      case "results":
        return t("groups.summary", { characters: totalCount, relationships: relationshipCount });
      default:
        return assertNever(view);
    }
  }

  return (
    <DetailSectionHeader
      actions={
        view === "emptyScope" || onCreate === undefined ? null : (
          <Button onClick={onCreate} ref={addButtonRef} type="button">
            <UiIcon name="plus" size={16} />
            {t("toolbar.create")}
          </Button>
        )
      }
      description={
        <p
          aria-busy={view === "loading"}
          aria-live="polite"
          className={view === "results" ? undefined : "sr-only"}
          role="status"
        >
          {announcement()}
        </p>
      }
      title={t("groups.heading")}
    />
  );
}
