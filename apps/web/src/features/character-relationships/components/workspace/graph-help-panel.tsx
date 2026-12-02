"use client";

import {
  ChevronsDownUp,
  FileText,
  GitBranch,
  GitFork,
  Info,
  type LucideIcon,
  Move,
  Route,
  SlidersHorizontal,
  Spline,
  Target,
  UserRound,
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

type GraphHelpTopic = "person" | "tree";

const HELP_TOPICS = {
  person: {
    copy: "panel",
    steps: [
      { icon: UserRound, key: "panel.steps.character" },
      { icon: Target, key: "panel.steps.depth" },
      { icon: ChevronsDownUp, key: "panel.steps.branches" },
      { icon: FileText, key: "panel.steps.details" },
      { icon: Route, key: "panel.steps.path" },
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
  { copy: string; steps: readonly { icon: LucideIcon; key: string }[] }
>;

export type GraphHelpStepView = { icon: LucideIcon; key: string; text: string; title: string };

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
        steps={steps.map(({ icon, key }) => ({
          icon,
          key,
          text: t(`${key}.text`),
          title: t(`${key}.title`),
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
      {steps.map(({ icon: Icon, key, text, title }) => (
        <li className="flex gap-3 py-4 first:pt-0" key={key}>
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
            <Icon aria-hidden className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="font-heading text-base font-semibold text-ink">{title}</h3>
            <p className="text-sm text-muted-foreground">{text}</p>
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
            showSide
          />
          <p className="text-xs text-muted-foreground">{tTree("caption")}</p>
        </>
      )}
    </div>
  );
}
