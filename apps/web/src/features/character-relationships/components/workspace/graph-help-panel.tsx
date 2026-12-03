"use client";

import {
  ChevronsDown,
  GitBranch,
  GitFork,
  Hash,
  Highlighter,
  Info,
  Keyboard,
  ListFilter,
  LocateFixed,
  type LucideIcon,
  MousePointer2,
  Move,
  Network,
  Orbit,
  Route,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Spline,
  ZoomIn,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GRAPH_PERSON_LEGEND_ORDER } from "../../model/workspace/graph-person-legend-tones";
import { GRAPH_TREE_LEGEND_ORDER } from "../../model/workspace/graph-tree-legend-keys";
import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphPersonLegendList } from "./graph-person-legend";
import { GraphTreeLegendList } from "./graph-tree-legend";
import { useCanvasFitHeight } from "./use-canvas-fit-height";

export type GraphHelpTopic = "genealogy" | "person" | "tree";

const HELP_TOPICS = {
  genealogy: {
    copy: "genealogy",
    steps: [
      { icon: GitFork, key: "genealogy.steps.modes" },
      { icon: Search, key: "genealogy.steps.search" },
      { icon: Highlighter, key: "genealogy.steps.highlight" },
      { icon: ChevronsDown, key: "genealogy.steps.collapse" },
      { icon: Route, key: "genealogy.steps.lines" },
    ],
  },
  person: {
    copy: "panel",
    steps: [
      { icon: Orbit, key: "panel.steps.rings" },
      { icon: Network, key: "panel.steps.lines" },
      { icon: Hash, key: "panel.steps.counts" },
      {
        icon: MousePointer2,
        key: "panel.steps.explore",
        touchKey: "panel.steps.explore.touchText",
      },
      { icon: Keyboard, key: "panel.steps.keyboard" },
      { icon: LocateFixed, key: "panel.steps.center" },
      { icon: GitFork, key: "panel.steps.branches" },
      { icon: ZoomIn, key: "panel.steps.zoom" },
      { icon: ListFilter, key: "panel.steps.filters" },
      { icon: ShieldCheck, key: "panel.steps.spoilers" },
    ],
  },
  tree: {
    copy: "tree",
    steps: [
      { icon: GitFork, key: "tree.steps.generations" },
      { icon: GitBranch, key: "tree.steps.scope" },
      { icon: SlidersHorizontal, key: "tree.steps.links" },
      { icon: Move, key: "tree.steps.explore" },
      { icon: Spline, key: "tree.steps.lines" },
    ],
  },
} as const satisfies Record<
  GraphHelpTopic,
  { copy: string; steps: readonly { icon: LucideIcon; key: string; touchKey?: string }[] }
>;

export type GraphHelpStepView = {
  icon: LucideIcon;
  key: string;
  text: string;
  title: string;
  touchText?: string;
};

type GraphHelpPanelProps = {
  fitsCanvas: boolean;
  id: string;
  onClose: () => void;
  onRestoreFocus: () => void;
  open: boolean;
  reserveColumn: boolean;
  topic: GraphHelpTopic;
  widthClass: WorkspaceWidthClass;
};

type GraphHelpStep = (typeof HELP_TOPICS)[GraphHelpTopic]["steps"][number];

export function GraphHelpPanel({
  fitsCanvas,
  id,
  onClose,
  onRestoreFocus,
  open,
  reserveColumn,
  topic,
  widthClass,
}: GraphHelpPanelProps) {
  const t = useTranslations("relationships.workspace.help");
  const isCompact = widthClass === "compact";
  const fitRef = useCanvasFitHeight(open && fitsCanvas && !isCompact && !reserveColumn);
  const { copy } = HELP_TOPICS[topic];
  const steps: readonly GraphHelpStep[] = HELP_TOPICS[topic].steps;

  const panel = (
    <GraphDetailsPanel
      appearance="person"
      autoFocus
      headingVariant="display"
      id={id}
      labels={{ close: t("panel.close"), description: t(`${copy}.description`) }}
      mediumPlacement="column"
      onClose={onClose}
      onRestoreFocus={onRestoreFocus}
      open={open}
      title={t("title")}
      widthClass={widthClass}
    >
      <GraphHelpSteps
        steps={steps.map((step) => ({
          icon: step.icon,
          key: step.key,
          text: t(`${step.key}.text`),
          title: t(`${step.key}.title`),
          ...("touchKey" in step ? { touchText: t(step.touchKey) } : {}),
        }))}
      />
      <GraphHelpLineKey topic={topic} />
      <div className="flex gap-3 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{t(`${copy}.note`)}</p>
      </div>
    </GraphDetailsPanel>
  );

  if (isCompact) return panel;
  if (reserveColumn) return <div className="relative w-90 shrink-0">{panel}</div>;
  return open ? (
    <div className="relative graph-person-canvas w-90 shrink-0" ref={fitRef}>
      {panel}
    </div>
  ) : null;
}

export function GraphHelpSteps({ steps }: { steps: readonly GraphHelpStepView[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {steps.map(({ icon: Icon, key, text, title, touchText }) => (
        <li className="flex gap-3 py-4 first:pt-0" key={key}>
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
            <Icon aria-hidden className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="font-heading text-base font-semibold text-ink">{title}</h3>
            {touchText === undefined ? (
              <p className="text-sm text-muted-foreground">{text}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                <span className="pointer-coarse:hidden">{text}</span>
                <span className="hidden pointer-coarse:inline">{touchText}</span>
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function GraphHelpLineKey({ topic }: { topic: GraphHelpTopic }) {
  const t = useTranslations("relationships.workspace.help.panel.legend");
  const tTree = useTranslations("relationships.workspace.tree.legend");
  const titleId = useId();

  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-heading text-base font-semibold text-ink" id={titleId}>
        {t("title")}
      </h3>
      {topic === "person" ? (
        <GraphPersonLegendList
          className="flex flex-col gap-2"
          labelledBy={titleId}
          tones={GRAPH_PERSON_LEGEND_ORDER}
        />
      ) : (
        <>
          <GraphTreeLegendList
            className="flex flex-col gap-2"
            keys={GRAPH_TREE_LEGEND_ORDER}
            labelledBy={titleId}
            scope={topic === "genealogy" ? "genealogy" : "branch"}
            showSide
          />
          <p className="text-xs text-muted-foreground">{tTree("caption")}</p>
        </>
      )}
    </div>
  );
}
