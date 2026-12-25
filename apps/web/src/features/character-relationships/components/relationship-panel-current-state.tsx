"use client";

import { UiIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";

import { RelationshipStateBadges } from "./relationship-state-badges";

const CURRENT_STATE_PLACEMENTS = {
  cardFooter: { container: "border-t border-border pt-3", heading: "h4" },
  standalone: { container: "rounded-xl border border-border p-3", heading: "h3" },
} as const;

type RelationshipPanelCurrentStateProps = {
  label: string;
  placement: keyof typeof CURRENT_STATE_PLACEMENTS;
  state: RelationshipPanelShownState;
};

export function RelationshipPanelCurrentState({
  label,
  placement,
  state,
}: RelationshipPanelCurrentStateProps) {
  const { container, heading: Heading } = CURRENT_STATE_PLACEMENTS[placement];

  return (
    <section
      className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2", container)}
      data-relationship-current-state={placement}
    >
      <Heading className="flex items-center gap-2 font-sans text-base font-semibold text-ink">
        <UiIcon className="shrink-0 text-muted-foreground" name="calendar" size={16} />
        {label}
      </Heading>
      <ul className="flex flex-wrap gap-1.5">
        <RelationshipStateBadges state={state} />
      </ul>
    </section>
  );
}
