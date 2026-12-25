"use client";

import type {
  CharacterGraphEdgeView,
  CharacterGraphNodeView,
  CharacterRelationshipPathView,
  Nullable,
} from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";

import type { GraphPathSelection } from "../../model/workspace/graph-path-panel";
import type { GraphPathStepDirection } from "../../model/workspace/graph-path-step";
import type { PathRouteLayout } from "./use-path-route-layout";

import { toGraphPathStep } from "../../model/workspace/graph-path-step";
import { toGraphSceneKey } from "../../model/workspace/graph-workspace-signature";
import { useGraphEdgeLabel } from "./use-graph-edge-label";
import { usePathRouteLayout } from "./use-path-route-layout";

const PATH_ROUTE_STYLES = {
  horizontal: {
    caption: "font-medium",
    connector: "mt-px flex h-14 w-full min-w-16 items-center",
    connectorIcon: "chevron-right",
    connectorLine: "min-w-0 flex-1 border-t-2 border-dotted border-muted-foreground/60",
    edge: "h-auto flex-col gap-1 px-2 py-1",
    item: "flex items-start",
    list: "flex w-max items-start p-1",
    name: "font-medium",
    node: "h-auto flex-col gap-1.5 rounded-xl px-3 py-2",
    oppositeIcon: "arrow-left",
    step: "flex flex-col items-center",
  },
  vertical: {
    caption: "max-w-full min-w-0 font-medium break-words",
    connector: "flex w-4 shrink-0 flex-col items-center",
    connectorIcon: "chevron-down",
    connectorLine: "min-h-0 flex-1 border-l-2 border-dotted border-muted-foreground/60",
    edge: "h-auto min-h-11 min-w-0 shrink flex-col items-start gap-1 px-2 py-2 text-left whitespace-normal",
    item: "flex min-w-0 flex-col",
    list: "flex flex-col p-1",
    name: "min-w-0 font-medium break-words",
    node: "h-auto w-full max-w-md justify-start gap-3 rounded-xl px-3 py-2 text-left whitespace-normal",
    oppositeIcon: "arrow-up",
    step: "flex min-w-0 items-stretch gap-2 py-1 pl-6",
  },
} as const satisfies Record<PathRouteLayout, Record<string, string>>;

export type GraphPathRouteOpen = (request: {
  selection: GraphPathSelection;
  trigger: HTMLElement;
}) => void;

type PathRouteDirection =
  { kind: "opposite"; spokenText: string; text: string } | { kind: "plain"; text: string };

type PathRouteStep = {
  caption: string;
  direction: Nullable<PathRouteDirection>;
  edge: CharacterGraphEdgeView;
  index: number;
};

type PathRouteStop = {
  node: CharacterGraphNodeView;
  step: Nullable<PathRouteStep>;
};

export function GraphPathRoute({
  onOpen,
  path,
}: {
  onOpen: GraphPathRouteOpen;
  path: CharacterRelationshipPathView;
}) {
  const t = useTranslations("relationships.workspace.path");
  const stops = usePathRouteStops(path);
  const { containerRef, layout, listRef } = usePathRouteLayout(toContentKey(stops));
  const styles = PATH_ROUTE_STYLES[layout];

  return (
    <div className="-mx-1 min-w-0 overflow-x-clip" ref={containerRef}>
      <ol
        aria-label={t("sequence")}
        className={styles.list}
        data-path-layout={layout}
        ref={listRef}
      >
        {stops.map(({ node, step }) => (
          <li className={styles.item} key={node.id}>
            <PathRouteNodeButton layout={layout} node={node} onOpen={onOpen} />
            {step === null ? null : (
              <PathRouteStepLink layout={layout} onOpen={onOpen} step={step} />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function PathRouteDirectionLine({
  direction,
  layout,
}: {
  direction: PathRouteDirection;
  layout: PathRouteLayout;
}) {
  if (direction.kind === "plain") {
    return <span className="text-xs font-normal text-muted-foreground">{direction.text}</span>;
  }

  return (
    <>
      <span
        aria-hidden
        className="flex max-w-full min-w-0 items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground"
      >
        <UiIcon name={PATH_ROUTE_STYLES[layout].oppositeIcon} size={12} />
        <span className="min-w-0 break-words">{direction.text}</span>
      </span>
      <span className="sr-only">{direction.spokenText}</span>
    </>
  );
}

function PathRouteNodeButton({
  layout,
  node,
  onOpen,
}: {
  layout: PathRouteLayout;
  node: CharacterGraphNodeView;
  onOpen: GraphPathRouteOpen;
}) {
  const styles = PATH_ROUTE_STYLES[layout];

  return (
    <Button
      className={styles.node}
      onClick={(event) =>
        onOpen({
          selection: { kind: "character", nodeId: node.id },
          trigger: event.currentTarget,
        })
      }
      size="card"
      type="button"
      variant="outline"
    >
      <Avatar aria-hidden size="lg">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className={styles.name}>{node.displayName}</span>
    </Button>
  );
}

function PathRouteStepLink({
  layout,
  onOpen,
  step,
}: {
  layout: PathRouteLayout;
  onOpen: GraphPathRouteOpen;
  step: PathRouteStep;
}) {
  const t = useTranslations("relationships.workspace.path");
  const styles = PATH_ROUTE_STYLES[layout];

  return (
    <div className={styles.step}>
      <span aria-hidden className={styles.connector}>
        <span className={styles.connectorLine} />
        <UiIcon className="text-muted-foreground" name={styles.connectorIcon} size={16} />
      </span>
      <Button
        className={styles.edge}
        onClick={(event) =>
          onOpen({
            selection: { edgeId: step.edge.id, kind: "step" },
            trigger: event.currentTarget,
          })
        }
        size="card"
        type="button"
        variant="ghost"
      >
        <span className="sr-only">{t("step", { index: step.index + 1 })}</span>
        <span className={styles.caption}>{step.caption}</span>
        {step.direction === null ? null : (
          <PathRouteDirectionLine direction={step.direction} layout={layout} />
        )}
      </Button>
    </div>
  );
}

function toContentKey(stops: readonly PathRouteStop[]): string {
  return toGraphSceneKey(
    stops.map(({ node, step }) => [
      node.id,
      node.displayName,
      step?.edge.id ?? null,
      step?.caption ?? null,
      step?.direction?.text ?? null,
    ]),
  );
}

function usePathRouteStops(path: CharacterRelationshipPathView): readonly PathRouteStop[] {
  const t = useTranslations("relationships.workspace.path.direction");
  const toLabel = useGraphEdgeLabel();

  function toDirection({
    direction,
    from,
    to,
  }: {
    direction: GraphPathStepDirection;
    from: CharacterGraphNodeView;
    to: CharacterGraphNodeView;
  }): Nullable<PathRouteDirection> {
    switch (direction) {
      case "against": {
        const names = { source: to.displayName, target: from.displayName };
        return { kind: "opposite", spokenText: t("actual", names), text: t("forward", names) };
      }
      case "along":
      case "none":
        return null;
      case "symmetric":
      case "unknown":
        return { kind: "plain", text: t(direction) };
      default:
        return assertNever(direction);
    }
  }

  return path.nodes.map((node, index) => {
    const edge = path.edges[index];
    const next = path.nodes[index + 1];
    if (edge === undefined || next === undefined) return { node, step: null };
    const { direction, label } = toGraphPathStep({ edge, fromId: node.id, toId: next.id });
    return {
      node,
      step: {
        caption: label.kind === "role" ? label.text : toLabel(edge),
        direction: toDirection({ direction, from: node, to: next }),
        edge,
        index,
      },
    };
  });
}
