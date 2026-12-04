"use client";

import type { CharacterGraphEdgeView, CharacterGraphNodeView } from "@app/shared";
import type { LucideIcon } from "lucide-react";
import type { Ref } from "react";

import { ArrowLeft, ArrowLeftRight, ArrowRight, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { GraphPairConnector } from "../../model/workspace/graph-pair-connector";

import { toGraphPairConnector } from "../../model/workspace/graph-pair-connector";

type ConnectorOrientation = "backward" | "forward" | "neutral" | "symmetric";

const CONNECTOR_ICONS = {
  backward: ArrowLeft,
  forward: ArrowRight,
  neutral: Minus,
  symmetric: ArrowLeftRight,
} as const satisfies Record<ConnectorOrientation, LucideIcon>;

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
  const titleId = useId();
  const connector = toGraphPairConnector(edges);
  const orientation = toConnectorOrientation({ connector, firstId: first.id });
  const ConnectorIcon = CONNECTOR_ICONS[orientation];
  const nameOf = (id: string) => (id === first.id ? first.displayName : second.displayName);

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
      <div aria-hidden className="flex items-start gap-2">
        <PairParticipant node={first} />
        <span
          className={cn(
            "mt-3 flex shrink-0 items-center justify-center rounded-full border border-border bg-card p-1.5",
            orientation === "neutral" ? "text-muted-foreground" : "text-foreground",
          )}
          data-connector={orientation}
        >
          <ConnectorIcon className="size-4" />
        </span>
        <PairParticipant node={second} />
      </div>
    </div>
  );
}

function PairParticipant({ node }: { node: CharacterGraphNodeView }) {
  return (
    <span className="flex min-w-0 flex-1 basis-0 flex-col items-center gap-1 text-center">
      <Avatar className="size-12 border-2 border-card ring-1 ring-border">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback className="font-heading text-base">
          {node.displayName.trim().charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="w-full font-heading text-sm leading-tight font-semibold wrap-anywhere text-ink">
        {node.displayName}
      </span>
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
