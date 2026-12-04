"use client";

import type { Nullable } from "@app/shared";

import { ChevronDown, Crown, Route, Search, TreeDeciduous } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { RelationshipPickerValueViewProps } from "../relationship-participant-picker";
import type { GraphPersonMapSearchSource } from "./graph-person-map-search";

import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphPersonMapSearchPopover } from "./graph-person-map-search";
import { GraphToolbarMoreActions } from "./graph-toolbar-more-actions";
import { GraphToolbarPickedValue } from "./graph-toolbar-picked-value";
import { TOOLBAR_ZONES, ToolbarSection } from "./graph-toolbar-section";
import { GraphTreeFiltersPanel } from "./graph-tree-filters-panel";
import { GraphTreeGenerationsControl } from "./graph-tree-generations-control";
import { GraphTreeScopeSwitch } from "./graph-tree-scope-switch";
import { useIsShortViewport } from "./use-is-short-viewport";

const TREE_TOOLBAR = {
  pickerId: "graph-workspace-root-picker",
  select: {
    compact: "w-full",
    regular: "w-60 max-w-85 min-w-0 grow basis-60",
  },
} as const;

type GraphTreeToolbarProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  compact: boolean;
  filtersTriggerId: string;
  immersive: boolean;
  onTreeOptionsChange: (options: TreeOptions) => void;
  params: GraphWorkspaceParams;
  rootParticipant: Nullable<RelationshipParticipant>;
  treeOptions: TreeOptions;
  treeSearch: Nullable<GraphPersonMapSearchSource>;
};

export function GraphTreeToolbar({
  actions,
  bookId,
  compact,
  filtersTriggerId,
  immersive,
  onTreeOptionsChange,
  params,
  rootParticipant,
  treeOptions,
  treeSearch,
}: GraphTreeToolbarProps) {
  const t = useTranslations("relationships.workspace");
  const isShort = useIsShortViewport();
  const layout = compact ? "compact" : "regular";
  const grouped = compact || isShort;

  return (
    <div className={TOOLBAR_ZONES.frame}>
      <div className={TOOLBAR_ZONES.clip}>
        <div className={TOOLBAR_ZONES.rows[layout]}>
          <ToolbarSection
            className={TOOLBAR_ZONES.grow[layout]}
            compact={compact}
            icon={TreeDeciduous}
            title={t("toolbar.sections.tree")}
          >
            {immersive ? null : (
              <GraphTreeScopeSwitch
                actions={actions}
                block={compact}
                params={params}
                size={compact ? "touch" : "toolbar"}
              />
            )}
            <div className={TREE_TOOLBAR.select[layout]}>
              <label className="sr-only" htmlFor={TREE_TOOLBAR.pickerId}>
                {t("picker.label")}
              </label>
              <RelationshipParticipantPicker
                bookId={bookId}
                clear={{ label: t("picker.clear"), onClear: actions.clearCharacter }}
                excludedIds={[]}
                id={TREE_TOOLBAR.pickerId}
                indicator={ChevronDown}
                invalid={false}
                onBlur={() => undefined}
                onChange={(participant) => actions.chooseCharacter(participant.id)}
                value={rootParticipant}
                valueView={TreeCenterPickedValue}
              />
            </div>
            <GraphTreeGenerationsControl actions={actions} compact={compact} params={params} />
          </ToolbarSection>
          <ToolbarSection
            className={TOOLBAR_ZONES.grow[layout]}
            compact={compact}
            icon={Search}
            title={t("toolbar.sections.searchAndView")}
          >
            {treeSearch === null ? null : (
              <GraphPersonMapSearchPopover {...treeSearch} compact={compact} copy="treeSearch" />
            )}
            <GraphTreeFiltersPanel
              onChange={onTreeOptionsChange}
              options={treeOptions}
              triggerId={filtersTriggerId}
              triggerSize={compact ? "touch" : "regular"}
            />
            {grouped ? (
              <GraphToolbarMoreActions
                onOpenPath={() => actions.openPath({ from: params.characterId })}
                triggerClassName={compact ? "size-11" : "size-10"}
              />
            ) : (
              <Button
                className="h-10"
                data-graph-path-origin="toolbar"
                onClick={() => actions.openPath({ from: params.characterId, origin: "toolbar" })}
                type="button"
                variant="secondary"
              >
                <Route aria-hidden className="size-4" />
                {t("pathEntry")}
              </Button>
            )}
          </ToolbarSection>
        </div>
      </div>
    </div>
  );
}

function TreeCenterPickedValue({ participant, textRef }: RelationshipPickerValueViewProps) {
  const t = useTranslations("relationships.workspace.picker");

  return (
    <GraphToolbarPickedValue
      caption={t("label")}
      icon={Crown}
      name={participant.name}
      textRef={textRef}
      tone="accent"
    />
  );
}
