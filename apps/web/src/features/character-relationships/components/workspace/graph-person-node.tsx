"use client";

import { Handle, type NodeProps, Position, useStore } from "@xyflow/react";
import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { GraphSceneFlowNode } from "./graph-scene-context";

import { toGraphPersonDetailLevel } from "../../model/workspace/graph-person-camera";
import { toGraphPersonLabelZoom } from "../../model/workspace/graph-person-labels";
import { GraphPersonBranchToggle } from "./graph-person-branch-toggle";
import { GraphPersonNamePlate } from "./graph-person-name-plate";
import { useGraphPersonScene } from "./graph-person-scene-context";
import { useGraphScene } from "./graph-scene-context";
import { useGraphNodeDescriptionId } from "./use-graph-node-description-id";
import { useRevealOnFocus } from "./use-reveal-on-focus";

const PERSON_NODE_STYLES = {
  avatar:
    "size-full border-2 border-card transition-opacity duration-150 motion-reduce:transition-none",
  button:
    "group/person relative flex cursor-pointer items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
  dimmed: "opacity-50",
  fallback: { default: "bg-border text-lg text-foreground", root: "font-heading text-3xl" },
  favorite:
    "absolute -top-0.5 -left-0.5 flex size-5 items-center justify-center rounded-full border border-card bg-favorite-soft text-favorite",
  frame: {
    default: "size-18 bg-card p-0.5 shadow-soft ring-1 ring-muted-foreground/60",
    root: "size-28 bg-primary/15 p-1 shadow-card ring-2 ring-primary",
  },
  handle: "opacity-0",
  hovered: "shadow-hover ring-2 ring-accent-border",
  plateWrap:
    "pointer-events-none absolute top-full left-1/2 mt-1.5 flex w-max -translate-x-1/2 items-center justify-center gap-1 text-center leading-tight text-foreground",
  selected: "ring-3 ring-ring ring-offset-2 ring-offset-card",
  wrapper:
    "group/person-node relative transition-opacity duration-200 motion-reduce:transition-none",
} as const;

export function GraphPersonNode({ id }: NodeProps<GraphSceneFlowNode>) {
  const t = useTranslations("relationships.workspace.node");
  const { characters, onBranchToggle, onCharacterOpen, selection } = useGraphScene();
  const { emphasis, labels, onFocusChange } = useGraphPersonScene();
  const revealOnFocus = useRevealOnFocus(id);
  const descriptionId = useGraphNodeDescriptionId();
  const characterButton = useRef<HTMLButtonElement>(null);
  const level = useStore((state) => toGraphPersonDetailLevel(state.transform[2]));
  const showPlate = useStore((state) => {
    const zoom = state.transform[2];
    const view = { level: toGraphPersonDetailLevel(zoom), zoom: toGraphPersonLabelZoom(zoom) };
    return labels(view).get(id)?.kind === "plate";
  });
  const presentation = characters.get(id);
  if (presentation === undefined) return null;

  const { branchSize, canCollapse, canExpand, isRoot, node } = presentation;
  const variant = isRoot ? "root" : "default";
  const isSelected = selection?.kind === "character" && selection.id === id;
  const isEmphasized = emphasis?.characterIds.has(id) ?? false;
  const isDimmed = emphasis !== null && !isEmphasized && !isRoot;
  const name = node.displayName;
  const label = isRoot
    ? t("openRoot", { name })
    : t(node.isFavorite ? "openFavorite" : "open", { name });

  return (
    <div className={PERSON_NODE_STYLES.wrapper}>
      <Handle
        className={PERSON_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Top}
        type="target"
      />
      <button
        aria-current={isSelected ? "true" : undefined}
        aria-describedby={descriptionId}
        aria-label={label}
        className={cn(
          PERSON_NODE_STYLES.button,
          PERSON_NODE_STYLES.frame[variant],
          isEmphasized && !isSelected && PERSON_NODE_STYLES.hovered,
          isSelected && PERSON_NODE_STYLES.selected,
        )}
        onBlur={() => onFocusChange({ focus: null, kind: "keyboard" })}
        onClick={() => onCharacterOpen(id)}
        onFocus={(event) => {
          revealOnFocus(event);
          if (event.currentTarget.matches(":focus-visible")) {
            onFocusChange({ focus: { id, kind: "character" }, kind: "keyboard" });
          }
        }}
        onMouseEnter={() => onFocusChange({ focus: { id, kind: "character" }, kind: "pointer" })}
        onMouseLeave={() => onFocusChange({ focus: null, kind: "pointer" })}
        ref={characterButton}
        type="button"
      >
        <Avatar className={cn(PERSON_NODE_STYLES.avatar, isDimmed && PERSON_NODE_STYLES.dimmed)}>
          {node.displayMedia === null ? null : (
            <AvatarImage
              alt=""
              className="object-cover"
              src={isRoot ? node.displayMedia.urls.card : node.displayMedia.urls.thumb}
            />
          )}
          <AvatarFallback className={PERSON_NODE_STYLES.fallback[variant]}>
            {name.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        {node.isFavorite ? (
          <span aria-hidden className={PERSON_NODE_STYLES.favorite}>
            <UiIcon name="heart-fill" size={10} />
          </span>
        ) : null}
        {showPlate ? (
          <span aria-hidden className={PERSON_NODE_STYLES.plateWrap}>
            <GraphPersonNamePlate
              isDimmed={isDimmed}
              isRoot={isRoot}
              lines={isRoot || level === "detail" ? 2 : 1}
              name={name}
            />
          </span>
        ) : null}
      </button>
      {canExpand || canCollapse ? (
        <GraphPersonBranchToggle
          count={branchSize}
          expanded={!canExpand}
          focusFallback={characterButton}
          name={name}
          onToggle={() => onBranchToggle(id)}
          revealed={isSelected}
        />
      ) : null}
      <Handle
        className={PERSON_NODE_STYLES.handle}
        isConnectable={false}
        position={Position.Bottom}
        type="source"
      />
    </div>
  );
}
