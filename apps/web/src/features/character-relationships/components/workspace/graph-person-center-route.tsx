"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { ArrowDown, ChevronRight, Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { GraphPersonRouteLink } from "../../model/workspace/graph-person-center-route";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphPresentationCharacter } from "../../model/workspace/graph-workspace-presentation";

import { GraphPersonRelationChip } from "./graph-person-relation-chip";
import { useGraphPairLabel } from "./use-graph-pair-label";

const CENTER_ROUTE_STYLES = {
  current: "border-primary/40 bg-primary/5",
  interactive:
    "cursor-pointer transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
  link: "ml-4 flex max-w-full cursor-pointer items-center gap-1.5 self-start rounded-full py-1 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  row: "flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left",
  title: "font-heading text-base font-semibold text-ink",
} as const;

type CenterRouteStep = {
  isRoot: boolean;
  link: Nullable<CenterRouteStepLink>;
  node: CharacterGraphNodeView;
};

type CenterRouteStepLink = {
  connectionId: string;
  semantics: GraphPairSemantics;
  target: CharacterGraphNodeView;
};

type GraphPersonCenterRouteProps = {
  characters: ReadonlyMap<string, GraphPresentationCharacter>;
  links: readonly GraphPersonRouteLink[];
  onOpenCharacter: (characterId: string) => void;
  onOpenConnection: (connectionId: string) => void;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
};

export function GraphPersonCenterRoute({
  characters,
  links,
  onOpenCharacter,
  onOpenConnection,
  semantics,
}: GraphPersonCenterRouteProps) {
  const t = useTranslations("relationships.workspace.panel.person");
  const titleId = useId();
  const steps = toCenterRouteSteps({ characters, links, semantics });
  if (steps === null) return null;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className={CENTER_ROUTE_STYLES.title} id={titleId}>
          {t("route.title")}
        </h3>
        <Badge variant="outline">{t("route.steps", { count: links.length })}</Badge>
      </div>
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => (
          <CenterRouteItem
            isCurrent={index === 0}
            key={step.node.id}
            onOpenCharacter={onOpenCharacter}
            onOpenConnection={onOpenConnection}
            step={step}
          />
        ))}
      </ol>
    </section>
  );
}

function CenterRouteCharacter({ isRoot, node }: { isRoot: boolean; node: CharacterGraphNodeView }) {
  const t = useTranslations("relationships.workspace.panel.person");

  return (
    <>
      <Avatar size="sm">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        {isRoot ? <Crown aria-hidden className="size-3.5 shrink-0 text-primary" /> : null}
        <span className="truncate text-sm font-medium">{node.displayName}</span>
        {isRoot ? <span className="sr-only">{t("root")}</span> : null}
      </span>
    </>
  );
}

function CenterRouteItem({
  isCurrent,
  onOpenCharacter,
  onOpenConnection,
  step,
}: {
  isCurrent: boolean;
  onOpenCharacter: (characterId: string) => void;
  onOpenConnection: (connectionId: string) => void;
  step: CenterRouteStep;
}) {
  const t = useTranslations("relationships.workspace.panel.person");
  const toLabel = useGraphPairLabel();
  const { isRoot, link, node } = step;

  return (
    <li className="flex flex-col gap-1">
      {isCurrent ? (
        <div className={cn(CENTER_ROUTE_STYLES.row, CENTER_ROUTE_STYLES.current)}>
          <CenterRouteCharacter isRoot={isRoot} node={node} />
        </div>
      ) : (
        <button
          aria-label={t(isRoot ? "route.selectRoot" : "route.selectCharacter", {
            name: node.displayName,
          })}
          className={cn(CENTER_ROUTE_STYLES.row, CENTER_ROUTE_STYLES.interactive)}
          onClick={() => onOpenCharacter(node.id)}
          type="button"
        >
          <CenterRouteCharacter isRoot={isRoot} node={node} />
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      )}
      {link === null ? null : (
        <button
          aria-label={t("route.openPair", {
            label: toLabel(link.semantics),
            source: node.displayName,
            target: link.target.displayName,
          })}
          className={CENTER_ROUTE_STYLES.link}
          onClick={() => onOpenConnection(link.connectionId)}
          type="button"
        >
          <ArrowDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <GraphPersonRelationChip semantics={link.semantics} />
        </button>
      )}
    </li>
  );
}

function toCenterRouteSteps({
  characters,
  links,
  semantics,
}: Pick<GraphPersonCenterRouteProps, "characters" | "links" | "semantics">): Nullable<
  CenterRouteStep[]
> {
  const [first] = links;
  if (first === undefined) return null;
  const ids = [first.fromId, ...links.map((link) => link.toId)];
  const steps: CenterRouteStep[] = [];
  for (const [index, id] of ids.entries()) {
    const character = characters.get(id);
    if (character === undefined) return null;
    const link = links[index];
    if (link === undefined) {
      steps.push({ isRoot: character.isRoot, link: null, node: character.node });
      continue;
    }
    const pair = semantics.get(link.connectionId);
    const target = characters.get(link.toId)?.node;
    if (pair === undefined || target === undefined) return null;
    steps.push({
      isRoot: character.isRoot,
      link: { connectionId: link.connectionId, semantics: pair, target },
      node: character.node,
    });
  }
  return steps;
}
