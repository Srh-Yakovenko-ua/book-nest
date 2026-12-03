"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CHARACTER_GRAPH_DEPTH_MAX, CHARACTER_GRAPH_DEPTH_MIN } from "@app/shared";
import { ChevronDown, Crown, LayoutDashboard, Network, Route, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { RelationshipPickerValueViewProps } from "../relationship-participant-picker";
import type { GraphPersonMapSearchSource } from "./graph-person-map-search";

import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";
import { GraphPersonLinesMenu } from "./graph-person-lines-menu";
import { GraphPersonLinesSwitch } from "./graph-person-lines-switch";
import { GraphPersonMapSearchPopover } from "./graph-person-map-search";
import { GraphPersonModeSwitch } from "./graph-person-mode-switch";
import { GraphToolbarMoreActions } from "./graph-toolbar-more-actions";
import { GraphToolbarPickedValue } from "./graph-toolbar-picked-value";

const PERSON_TOOLBAR = {
  clip: "-m-1 overflow-hidden p-1",
  controls: "flex flex-wrap items-center gap-2",
  depthOptions: Array.from(
    { length: CHARACTER_GRAPH_DEPTH_MAX - CHARACTER_GRAPH_DEPTH_MIN + 1 },
    (_, index) => CHARACTER_GRAPH_DEPTH_MIN + index,
  ),
  frame: "rounded-xl border border-border bg-card p-3",
  grow: {
    compact: "",
    regular: "grow",
  },
  heading: "flex items-center gap-1.5 font-sans text-xs font-medium text-muted-foreground",
  headingIcon: "size-3.5 shrink-0 text-primary",
  pickerId: "graph-workspace-root-picker",
  rows: {
    compact: "flex flex-col gap-2",
    regular: "flex max-w-full min-w-0 flex-wrap gap-4",
  },
  section:
    "relative flex min-w-0 flex-col gap-2 before:absolute before:inset-y-0 before:-left-2 before:w-px before:bg-border",
  select: {
    compact: "w-full",
    regular: "w-60 max-w-85 min-w-0 grow basis-60",
  },
} as const;

type GraphPersonToolbarProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  compact: boolean;
  filtersTriggerId: string;
  mapSearch: Nullable<GraphPersonMapSearchSource>;
  params: GraphWorkspaceParams;
  rootParticipant: Nullable<RelationshipParticipant>;
};

export function GraphPersonToolbar({
  actions,
  bookId,
  compact,
  filtersTriggerId,
  mapSearch,
  params,
  rootParticipant,
}: GraphPersonToolbarProps) {
  const t = useTranslations("relationships.workspace");
  const layout = compact ? "compact" : "regular";
  const visibleMapSearch = params.personMode === "map" ? mapSearch : null;
  const openPath = () => actions.openPath({ from: params.characterId, origin: "toolbar" });

  return (
    <div className={PERSON_TOOLBAR.frame}>
      <div className={PERSON_TOOLBAR.clip}>
        <div className={PERSON_TOOLBAR.rows[layout]}>
          <ToolbarSection
            className={PERSON_TOOLBAR.grow[layout]}
            compact={compact}
            icon={Network}
            title={t("toolbar.sections.surroundings")}
          >
            <div className={PERSON_TOOLBAR.select[layout]}>
              <label className="sr-only" htmlFor={PERSON_TOOLBAR.pickerId}>
                {t("picker.caption")}
              </label>
              <RelationshipParticipantPicker
                bookId={bookId}
                clear={{
                  hint: t("picker.clearCenter"),
                  label: t("picker.clearCenter"),
                  onClear: actions.clearCharacter,
                }}
                excludedIds={[]}
                id={PERSON_TOOLBAR.pickerId}
                indicator={ChevronDown}
                invalid={false}
                onBlur={() => undefined}
                onChange={(participant) => actions.chooseCharacter(participant.id)}
                value={rootParticipant}
                valueView={CenterPickedValue}
              />
            </div>
            <div className={cn("flex items-center gap-2", compact && "w-full")}>
              <div className={cn(compact && "min-w-0 flex-1")}>
                <Segmented
                  block={compact}
                  label={t("depth.label")}
                  onValueChange={(value) => actions.setDepth(Number(value))}
                  options={PERSON_TOOLBAR.depthOptions.map((depth) => ({
                    hint: t("depth.hint", { depth: String(depth) }),
                    label: t("depth.short", { depth }),
                    value: String(depth),
                  }))}
                  size={compact ? "touch" : "toolbar"}
                  value={String(params.depth)}
                />
              </div>
              <GraphPersonFiltersPanel
                categories={params.categories}
                onChange={actions.setFilters}
                onReset={actions.resetFilters}
                triggerId={filtersTriggerId}
                triggerSize={compact ? "touch" : "regular"}
                types={params.types}
              />
            </div>
          </ToolbarSection>
          <div className={cn(PERSON_TOOLBAR.rows[layout], PERSON_TOOLBAR.grow[layout])}>
            <ToolbarSection
              className={PERSON_TOOLBAR.grow[layout]}
              compact={compact}
              icon={Search}
              title={t("toolbar.sections.search")}
            >
              {visibleMapSearch === null ? null : (
                <GraphPersonMapSearchPopover {...visibleMapSearch} compact={compact} />
              )}
              {compact && visibleMapSearch !== null ? (
                <GraphToolbarMoreActions onOpenPath={openPath} triggerClassName="size-11" />
              ) : (
                <Button
                  className={compact ? "h-11 w-full" : "h-10"}
                  data-graph-path-origin="toolbar"
                  onClick={openPath}
                  type="button"
                  variant="secondary"
                >
                  <Route aria-hidden className="size-4" />
                  {t("pathEntry")}
                </Button>
              )}
            </ToolbarSection>
            <ToolbarSection
              compact={compact}
              icon={LayoutDashboard}
              title={t("toolbar.sections.view")}
            >
              {compact ? (
                <>
                  <div className="min-w-0 flex-1">
                    <GraphPersonModeSwitch actions={actions} block params={params} size="touch" />
                  </div>
                  {params.personMode === "map" ? (
                    <GraphPersonLinesMenu actions={actions} params={params} />
                  ) : null}
                </>
              ) : (
                <>
                  {params.personMode === "map" ? (
                    <GraphPersonLinesSwitch actions={actions} params={params} />
                  ) : null}
                  <GraphPersonModeSwitch
                    actions={actions}
                    block={false}
                    params={params}
                    size="toolbar"
                  />
                </>
              )}
            </ToolbarSection>
          </div>
        </div>
      </div>
    </div>
  );
}

function CenterPickedValue({ participant, textRef }: RelationshipPickerValueViewProps) {
  const t = useTranslations("relationships.workspace.picker");

  return (
    <GraphToolbarPickedValue
      caption={t("caption")}
      icon={Crown}
      name={participant.name}
      textRef={textRef}
      tone="accent"
    />
  );
}

function ToolbarSection({
  children,
  className,
  compact,
  icon: Icon,
  title,
}: {
  children: ReactNode;
  className?: string;
  compact: boolean;
  icon: LucideIcon;
  title: string;
}) {
  const headingId = useId();

  return (
    <div aria-labelledby={headingId} className={cn(PERSON_TOOLBAR.section, className)} role="group">
      <p className={compact ? "sr-only" : PERSON_TOOLBAR.heading} id={headingId}>
        <Icon aria-hidden className={PERSON_TOOLBAR.headingIcon} />
        {title}
      </p>
      <div className={PERSON_TOOLBAR.controls}>{children}</div>
    </div>
  );
}
