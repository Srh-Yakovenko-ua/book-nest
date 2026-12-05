"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { useGraphNetworkScene } from "./graph-network-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { isHoverPointer } from "./is-hover-pointer";
import { useGraphNodeDescriptionId } from "./use-graph-node-description-id";
import { useRevealOnFocus } from "./use-reveal-on-focus";

const CHARACTER_NODE_STYLES = {
  avatar: "size-12 zoom-overview:size-16 zoom-details:size-9",
  avatarFallback: "bg-primary/15 text-base font-semibold text-accent-foreground",
  avatarImage: "object-cover transition-opacity motion-reduce:transition-none",
  card: "flex h-28 w-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border p-2 zoom-details:gap-0.5 text-center shadow-sm transition outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
  dimmedAvatarImage: "opacity-60",
  handle: "opacity-0",
  highlighted: {
    avatar: "zoom-overview:size-10",
    name: "zoom-overview:flex zoom-overview:text-lg",
  },
  name: "flex w-full min-w-0 items-start justify-center gap-1 text-sm leading-tight font-semibold zoom-overview:hidden",
  pairs: "hidden text-xs text-muted-foreground zoom-details:block",
  selectedMeta: "text-accent-foreground",
  state: {
    dimmed:
      "border-border/60 bg-card/80 text-muted-foreground shadow-none hover:bg-card hover:text-foreground",
    emphasized: "border-primary/70 bg-card text-foreground ring-2 ring-primary/15",
    idle: "border-border bg-card text-foreground hover:border-accent-border hover:shadow-md",
    selected: "border-primary bg-accent text-ink shadow-md ring-4 ring-primary/25",
  },
} as const;

type CharacterCardState = keyof typeof CHARACTER_NODE_STYLES.state;

export function GraphCharacterNode({ id }: NodeProps<GraphSceneFlowNode>) {
  const t = useTranslations("relationships.workspace.network.node");
  const { characters, onCharacterOpen, selection } = useGraphScene();
  const { emphasis, index, onHoverChange } = useGraphNetworkScene();
  const revealOnFocus = useRevealOnFocus(id);
  const descriptionId = useGraphNodeDescriptionId();
  const presentation = characters.get(id);
  if (presentation === undefined) return null;

  const { node } = presentation;
  const name = node.displayName;
  const pairs = index.connectionIdsByNodeId.get(id)?.length ?? 0;
  const isSelected = selection?.kind === "character" && selection.id === id;
  const isEmphasized = emphasis?.characterIds.has(id) ?? false;
  const isDimmed = emphasis !== null && !isEmphasized && !isSelected;
  const isHighlighted = isSelected || isEmphasized;

  return (
    <div className="relative">
      <Handle
        className={CHARACTER_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Top}
        type="target"
      />
      <button
        aria-current={isSelected ? "true" : undefined}
        aria-describedby={descriptionId}
        aria-label={t(node.isFavorite ? "openFavorite" : "open", { name, pairs })}
        className={cn(
          CHARACTER_NODE_STYLES.card,
          CHARACTER_NODE_STYLES.state[toCardState({ isDimmed, isEmphasized, isSelected })],
        )}
        onClick={() => onCharacterOpen(id)}
        onFocus={revealOnFocus}
        onPointerEnter={(event) => {
          if (isHoverPointer(event)) onHoverChange({ id, kind: "character" });
        }}
        onPointerLeave={() => onHoverChange(null)}
        type="button"
      >
        <Avatar
          className={cn(
            CHARACTER_NODE_STYLES.avatar,
            isHighlighted && CHARACTER_NODE_STYLES.highlighted.avatar,
          )}
        >
          {node.displayMedia === null ? null : (
            <AvatarImage
              alt=""
              className={cn(
                CHARACTER_NODE_STYLES.avatarImage,
                isDimmed && CHARACTER_NODE_STYLES.dimmedAvatarImage,
              )}
              src={node.displayMedia.urls.thumb}
            />
          )}
          <AvatarFallback className={CHARACTER_NODE_STYLES.avatarFallback}>
            {name.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span
          aria-hidden
          className={cn(
            CHARACTER_NODE_STYLES.name,
            isHighlighted && CHARACTER_NODE_STYLES.highlighted.name,
          )}
        >
          {node.isFavorite ? (
            <UiIcon className="mt-0.5 shrink-0 text-favorite" name="heart-fill" size={10} />
          ) : null}
          <TruncatedText lines={2} text={name} />
        </span>
        <span
          aria-hidden
          className={cn(
            CHARACTER_NODE_STYLES.pairs,
            isSelected && CHARACTER_NODE_STYLES.selectedMeta,
          )}
        >
          {t("pairs", { count: pairs })}
        </span>
      </button>
      <Handle
        className={CHARACTER_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Bottom}
        type="source"
      />
    </div>
  );
}

function toCardState({
  isDimmed,
  isEmphasized,
  isSelected,
}: {
  isDimmed: boolean;
  isEmphasized: boolean;
  isSelected: boolean;
}): CharacterCardState {
  if (isSelected) return "selected";
  if (isEmphasized) return "emphasized";
  return isDimmed ? "dimmed" : "idle";
}
