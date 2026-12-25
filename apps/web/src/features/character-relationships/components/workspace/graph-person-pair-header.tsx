"use client";

import type { CharacterGraphEdgeView, CharacterGraphNodeView } from "@app/shared";
import type { LucideIcon } from "lucide-react";
import type { Ref } from "react";

import { ArrowLeft, ArrowLeftRight, ArrowRight, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { RelationshipPairSide } from "../../model/use-relationship-pair-sides";
import type { GraphPairConnector } from "../../model/workspace/graph-pair-connector";

import { useRelationshipPairSides } from "../../model/use-relationship-pair-sides";
import { toGraphPairConnector } from "../../model/workspace/graph-pair-connector";

type ConnectorOrientation = "backward" | "forward" | "neutral" | "symmetric";

const CONNECTOR_ICONS = {
  backward: ArrowLeft,
  forward: ArrowRight,
  neutral: Minus,
  symmetric: ArrowLeftRight,
} as const satisfies Record<ConnectorOrientation, LucideIcon>;

const PAIR_HEADER_LAYOUT = {
  middle: "flex w-8 shrink-0 justify-center",
  row: "flex gap-2",
  side: "flex min-w-0 flex-1 basis-0 flex-col items-center text-center",
} as const;

type GraphPersonPairHeaderProps = {
  edges: readonly CharacterGraphEdgeView[];
  first: CharacterGraphNodeView;
  focusRef?: Ref<HTMLDivElement>;
  second: CharacterGraphNodeView;
};

export function GraphPersonPairHeader({
  edges,
  first,
  focusRef,
  second,
}: GraphPersonPairHeaderProps) {
  const t = useTranslations("relationships.workspace.panel");
  const toPairSides = useRelationshipPairSides();
  const titleId = useId();
  const connector = toGraphPairConnector(edges);
  const orientation = toConnectorOrientation({ connector, firstId: first.id });
  const ConnectorIcon = CONNECTOR_ICONS[orientation];
  const nameOf = (id: string) => (id === first.id ? first.displayName : second.displayName);
  const [single] = edges;
  const sides =
    single === undefined || edges.length > 1 ? null : toPairSides({ edge: single, first, second });
  const describedSides = sides?.filter(hasSideText) ?? [];

  return (
    <div
      aria-labelledby={titleId}
      className="flex flex-col gap-2 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      ref={focusRef}
      role="group"
      tabIndex={-1}
    >
      <h3 className="sr-only" id={titleId}>
        {t("connection.title", { source: first.displayName, target: second.displayName })}
      </h3>
      {connector.kind === "neutral" ? null : (
        <p className="sr-only">
          {connector.kind === "directed"
            ? t("connection.direction", {
                source: nameOf(connector.sourceId),
                target: nameOf(connector.targetId),
              })
            : t("person.direction.symmetric")}
        </p>
      )}
      {describedSides.length === 0 ? null : (
        <dl className="sr-only">
          {describedSides.map((side) => (
            <div key={side.participantId}>
              <dt>{nameOf(side.participantId)}</dt>
              {side.role === null ? null : <dd>{side.role}</dd>}
              {side.note === null ? null : <dd>{side.note}</dd>}
            </div>
          ))}
        </dl>
      )}
      <div aria-hidden className="flex flex-col gap-1">
        <div className={cn(PAIR_HEADER_LAYOUT.row, "items-center")}>
          <PairAvatar node={first} />
          <span className={PAIR_HEADER_LAYOUT.middle}>
            <span
              className={cn(
                "flex items-center justify-center rounded-full border border-border bg-card p-1.5",
                orientation === "neutral" ? "text-muted-foreground" : "text-foreground",
              )}
              data-connector={orientation}
            >
              <ConnectorIcon className="size-4" />
            </span>
          </span>
          <PairAvatar node={second} />
        </div>
        <div className={PAIR_HEADER_LAYOUT.row}>
          <PairName node={first} />
          <span className={PAIR_HEADER_LAYOUT.middle} />
          <PairName node={second} />
        </div>
        {sides === null || describedSides.length === 0 ? null : (
          <div className={cn(PAIR_HEADER_LAYOUT.row, "pt-1")} data-pair-header-roles>
            <PairSideText side={sides[0]} />
            <span className={PAIR_HEADER_LAYOUT.middle} />
            <PairSideText side={sides[1]} />
          </div>
        )}
      </div>
    </div>
  );
}

function hasSideText(side: RelationshipPairSide): boolean {
  return side.role !== null || side.note !== null;
}

function PairAvatar({ node }: { node: CharacterGraphNodeView }) {
  return (
    <span className={PAIR_HEADER_LAYOUT.side}>
      <Avatar className="size-12 border-2 border-card ring-1 ring-border">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback className="font-heading text-base">
          {node.displayName.trim().charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
    </span>
  );
}

function PairName({ node }: { node: CharacterGraphNodeView }) {
  return (
    <span className={PAIR_HEADER_LAYOUT.side}>
      <span className="w-full font-heading text-sm leading-tight font-semibold wrap-anywhere text-ink sm:text-lg">
        {node.displayName}
      </span>
    </span>
  );
}

function PairSideText({ side }: { side: RelationshipPairSide }) {
  return (
    <span className={cn(PAIR_HEADER_LAYOUT.side, "gap-1")}>
      {side.role === null ? null : (
        <span
          className="max-w-full rounded-full bg-muted px-2 py-0.5 text-xs font-medium wrap-anywhere text-foreground"
          data-pair-side-role
        >
          {side.role}
        </span>
      )}
      {side.note === null ? null : (
        <span
          className="max-w-full text-xs wrap-anywhere text-muted-foreground"
          data-pair-side-note
        >
          {side.note}
        </span>
      )}
    </span>
  );
}

function toConnectorOrientation({
  connector,
  firstId,
}: {
  connector: GraphPairConnector;
  firstId: string;
}): ConnectorOrientation {
  if (connector.kind !== "directed") return connector.kind;
  return connector.sourceId === firstId ? "forward" : "backward";
}
