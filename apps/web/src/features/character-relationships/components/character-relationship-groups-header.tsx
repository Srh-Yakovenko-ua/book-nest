"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type { RelationshipGroupsEmptyTitles } from "../model/use-relationship-groups-empty-titles";
import type { RelationshipListView } from "./relationship-list-content";

type CharacterRelationshipGroupsHeaderProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  emptyTitles: RelationshipGroupsEmptyTitles;
  onCreate?: () => void;
  view: RelationshipListView;
};

export function CharacterRelationshipGroupsHeader({
  addButtonRef,
  emptyTitles,
  onCreate,
  view,
}: CharacterRelationshipGroupsHeaderProps) {
  const t = useTranslations("relationships");
  const isEmptyScope = view === "emptyScope";

  return (
    <DetailSectionHeader
      actions={
        isEmptyScope || onCreate === undefined ? null : (
          <Button onClick={onCreate} ref={addButtonRef} type="button">
            <UiIcon name="plus" size={16} />
            {t("toolbar.create")}
          </Button>
        )
      }
      description={
        <p aria-live="polite" className="sr-only" role="status">
          {isEmptyScope ? emptyTitles.emptyScope : null}
        </p>
      }
      title={t("groups.heading")}
    />
  );
}
