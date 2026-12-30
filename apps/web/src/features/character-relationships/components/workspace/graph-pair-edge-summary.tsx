import type { CharacterGraphEdgeView, Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

import { isMaskedGraphEdge } from "../../model/workspace/graph-person-semantics";

export type GraphPairEdgeSummaryIds = {
  caption: string;
  description: string;
  title: string;
};

type GraphPairEdgeCardAria = {
  describedBy: string | undefined;
  labelledBy: string;
};

type GraphPairEdgeSummaryProps = {
  caption: Nullable<string>;
  edge: CharacterGraphEdgeView;
  icon: LucideIcon;
  ids: GraphPairEdgeSummaryIds;
  title: string;
  toneClassName: string;
};

export function GraphPairEdgeSummary({
  caption,
  edge,
  icon: Icon,
  ids,
  title,
  toneClassName,
}: GraphPairEdgeSummaryProps) {
  const description = toSafeDescription(edge);

  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full border",
          toneClassName,
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className="block font-heading text-base leading-snug font-semibold wrap-anywhere text-ink sm:text-lg"
          id={ids.title}
        >
          {title}
        </span>
        {caption === null ? null : (
          <span className="block text-xs wrap-anywhere text-muted-foreground" id={ids.caption}>
            {caption}
          </span>
        )}
        {description === null ? null : (
          <span
            className="mt-1 block text-sm leading-snug font-normal wrap-anywhere text-foreground"
            id={ids.description}
          >
            {description}
          </span>
        )}
      </span>
    </span>
  );
}

export function toGraphPairEdgeCardAria({
  edge,
  ids,
}: {
  edge: CharacterGraphEdgeView;
  ids: GraphPairEdgeSummaryIds;
}): GraphPairEdgeCardAria {
  if (isMaskedGraphEdge(edge)) return { describedBy: undefined, labelledBy: ids.title };
  return {
    describedBy: toSafeDescription(edge) === null ? undefined : ids.description,
    labelledBy: `${ids.title} ${ids.caption}`,
  };
}

export function toGraphPairEdgeSummaryIds(cardId: string): GraphPairEdgeSummaryIds {
  return {
    caption: `${cardId}-caption`,
    description: `${cardId}-description`,
    title: `${cardId}-title`,
  };
}

function toSafeDescription(edge: CharacterGraphEdgeView): Nullable<string> {
  if (isMaskedGraphEdge(edge) || edge.descriptionHidden) return null;
  const description = edge.description?.trim() ?? "";
  return description === "" ? null : description;
}
