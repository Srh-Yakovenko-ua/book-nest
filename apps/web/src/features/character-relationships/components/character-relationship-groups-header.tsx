"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type CharacterRelationshipGroupsHeaderProps = {
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  headingRef: RefObject<Nullable<HTMLHeadingElement>>;
  onCreate?: () => void;
  scopeEmptyTitle: Nullable<string>;
};

export function CharacterRelationshipGroupsHeader({
  addButtonRef,
  headingRef,
  onCreate,
  scopeEmptyTitle,
}: CharacterRelationshipGroupsHeaderProps) {
  const t = useTranslations("relationships");

  return (
    <DetailSectionHeader
      actions={
        onCreate === undefined ? null : (
          <Button onClick={onCreate} ref={addButtonRef} type="button">
            <UiIcon name="plus" size={16} />
            {t("toolbar.create")}
          </Button>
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
