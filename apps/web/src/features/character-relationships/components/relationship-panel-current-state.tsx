"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";

import { RelationshipStateBadges } from "./relationship-state-badges";

type RelationshipPanelCurrentStateProps = {
  state: RelationshipPanelShownState;
};

export function RelationshipPanelCurrentState({ state }: RelationshipPanelCurrentStateProps) {
  const t = useTranslations("relationships.details");

  return (
    <section className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <UiIcon className="text-muted-foreground" name="calendar" size={16} />
        {t("state")}
      </h3>
      <ul className="flex flex-wrap gap-1.5">
        <RelationshipStateBadges state={state} />
      </ul>
    </section>
  );
}
