"use client";

import type { Nullable } from "@app/shared";

import { CHARACTER_GRAPH_DEPTH_MAX, CHARACTER_GRAPH_DEPTH_MIN } from "@app/shared";
import { ChevronDown, Crown, LayoutDashboard, Network, Route, Search } from "lucide-react";
import { useTranslations } from "next-intl";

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
import { TOOLBAR_ZONES, ToolbarSection } from "./graph-toolbar-section";

const PERSON_TOOLBAR = {
  depthOptions: Array.from(
    { length: CHARACTER_GRAPH_DEPTH_MAX - CHARACTER_GRAPH_DEPTH_MIN + 1 },
    (_, index) => CHARACTER_GRAPH_DEPTH_MIN + index,
  ),
  pickerId: "graph-workspace-root-picker",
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
    <div className={TOOLBAR_ZONES.frame}>
      <div className={TOOLBAR_ZONES.clip}>
        <div className={TOOLBAR_ZONES.rows[layout]}>
          <ToolbarSection
            className={TOOLBAR_ZONES.grow[layout]}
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
          <div className={cn(TOOLBAR_ZONES.rows[layout], TOOLBAR_ZONES.grow[layout])}>
            <ToolbarSection
              className={TOOLBAR_ZONES.grow[layout]}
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
