"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type { RelationshipOwnerManagement } from "../model/relationship-owner";

type CharacterRelationshipGroupsHeaderProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  headingRef: RefObject<Nullable<HTMLHeadingElement>>;
  onCreate?: () => void;
  ownerManagement?: RelationshipOwnerManagement;
  scopeEmptyTitle: Nullable<string>;
};

export function CharacterRelationshipGroupsHeader({
  addButtonRef,
  headingRef,
  onCreate,
  ownerManagement,
  scopeEmptyTitle,
}: CharacterRelationshipGroupsHeaderProps) {
  const t = useTranslations("relationships");

  return (
    <DetailSectionHeader
      actions={
        onCreate === undefined && ownerManagement === undefined ? null : (
          <>
            {ownerManagement === undefined ? null : (
              <Button
                className="max-sm:min-h-11"
                id={ownerManagement.manageButtonId}
                onClick={ownerManagement.onManage}
                size="card"
                type="button"
                variant="outline"
              >
                <UiIcon name="settings" size={16} />
                {t("owner.manage")}
              </Button>
            )}
            {onCreate === undefined ? null : (
              <Button onClick={onCreate} ref={addButtonRef} size="card" type="button">
                <UiIcon name="plus" size={16} />
                {t("toolbar.create")}
              </Button>
            )}
          </>
        )
      }
      description={
        <p aria-live="polite" className="sr-only" role="status">
          {scopeEmptyTitle}
        </p>
      }
      ref={headingRef}
      title={t("groups.heading")}
    />
  );
}
