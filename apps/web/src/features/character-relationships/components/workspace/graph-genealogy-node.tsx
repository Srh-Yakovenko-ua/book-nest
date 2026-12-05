"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { Handle, type NodeProps, Position, useStore } from "@xyflow/react";
import { ChevronsDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { GenealogyZoomLevel } from "../../model/workspace/graph-genealogy-camera";
import type { GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphGenealogyCanvas, GraphGenealogyHouseMark } from "./graph-tree-scene-context";

import {
  GENEALOGY_CAMERA,
  toGenealogyShortName,
  toGenealogyZoomLevel,
} from "../../model/workspace/graph-genealogy-camera";
import { TREE_LAYOUT } from "../../model/workspace/graph-tree-layout";
import { toGraphGenealogyHouseTone } from "./graph-genealogy-tones";
import { useGraphScene } from "./graph-scene-context";
import { useGraphTreeScene } from "./graph-tree-scene-context";
import { useGraphNodeDescriptionId } from "./use-graph-node-description-id";
import { useRevealOnFocus } from "./use-reveal-on-focus";

const GENEALOGY_NODE_STYLES = {
  button:
    "relative flex size-full cursor-pointer items-center overflow-hidden rounded-full bg-card text-left shadow-soft transition-shadow outline-none hover:shadow-hover focus-visible:outline-ring focus-visible:outline-solid motion-reduce:transition-none",
  caption:
    "pointer-events-none absolute bottom-full left-1/2 mb-5 flex w-max max-w-44 origin-bottom -translate-x-1/2 rounded-xl border border-primary/40 bg-card px-3 py-1 text-sm font-semibold text-ink shadow-soft",
  dimmed: "opacity-75 grayscale",
  expand:
    "absolute top-full left-1/2 flex min-h-6 origin-top -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground shadow-soft outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
  frame: {
    default: "border-border",
    focus: "border-primary",
    side: "border-dashed border-muted-foreground",
    sideFocus: "border-dashed border-primary",
  },
  level: {
    details: {
      expand: "mt-3 scale-125",
      frame: "border-2 focus-visible:outline-2 focus-visible:outline-offset-8",
      selected: "ring-3 ring-ring ring-offset-2 ring-offset-card",
      stripe: "w-2",
    },
    exploration: {
      expand: "mt-4 scale-175",
      frame: "border-2 focus-visible:outline-3 focus-visible:outline-offset-10",
      selected: "ring-4 ring-ring ring-offset-2 ring-offset-card",
      stripe: "w-2",
    },
    overview: {
      expand: "mt-5 scale-225",
      frame: "border-4 focus-visible:outline-4 focus-visible:outline-offset-14",
      selected: "ring-6 ring-ring ring-offset-2 ring-offset-card",
      stripe: "w-10",
    },
  },
  name: {
    details: "font-heading text-base leading-tight font-semibold text-ink",
    exploration: "font-heading text-2xl leading-tight font-semibold text-ink",
  },
  secondary: { plain: "text-muted-foreground", tinted: "text-foreground" },
  stripe: "absolute inset-y-0 left-0",
  tint: { base: "absolute inset-0", family: "bg-accent/70", focus: "bg-primary/10" },
} as const;

export function GraphGenealogyNode({ id }: NodeProps<GraphSceneFlowNode>) {
  const t = useTranslations("relationships.workspace.genealogy.node");
  const { characters, onCharacterOpen, selection } = useGraphScene();
  const { genealogy, rootId, sideIds } = useGraphTreeScene();
  const level = useStore((state) => toGenealogyZoomLevel(state.transform[2]));
  const revealOnFocus = useRevealOnFocus(id);
  const descriptionId = useGraphNodeDescriptionId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const presentation = characters.get(id);
  if (presentation === undefined || genealogy === null) return null;

  const { node } = presentation;
  const house = genealogy.houseById.get(id) ?? null;
  const hidden = genealogy.hiddenDescendantsById.get(id) ?? 0;
  const isSelected = selection?.kind === "character" && selection.id === id;
  const isFocus = rootId === id;
  const isSide = sideIds.has(id);
  const isHighlighted = genealogy.highlightIds?.has(id) === true;
  const isDimmed = genealogy.highlightIds !== null && !isHighlighted && !isSelected;
  const tint = toTint({ genealogy, isFocus, isHighlighted });
  const looks = GENEALOGY_NODE_STYLES.level[level];
  const box = TREE_LAYOUT.node.default;
  const label = [
    t(node.isFavorite ? "openFavorite" : "open", { name: node.displayName }),
    house === null ? null : house.name,
    isSide ? t("side") : null,
    hidden > 0 ? t("collapsedState", { count: hidden }) : null,
  ]
    .filter((part) => part !== null)
    .join(", ");

  return (
    <div
      className={cn(
        "relative transition-opacity motion-reduce:transition-none",
        isDimmed && GENEALOGY_NODE_STYLES.dimmed,
      )}
      style={{ height: box.height, width: box.width }}
    >
      <Handle className="opacity-0" isConnectable={false} position={Position.Top} type="target" />
      <button
        aria-current={isSelected ? "true" : undefined}
        aria-describedby={descriptionId}
        aria-label={label}
        className={cn(
          GENEALOGY_NODE_STYLES.button,
          looks.frame,
          GENEALOGY_NODE_STYLES.frame[toFrame({ isFocus, isSide })],
          isSelected && looks.selected,
        )}
        onClick={() => onCharacterOpen(id)}
        onFocus={revealOnFocus}
        ref={buttonRef}
        type="button"
      >
        {tint === null ? null : (
          <span aria-hidden className={cn(GENEALOGY_NODE_STYLES.tint.base, tint)} />
        )}
        {house === null ? null : (
          <span
            aria-hidden
            className={cn(
              GENEALOGY_NODE_STYLES.stripe,
              looks.stripe,
              toGraphGenealogyHouseTone(house.tone).stripe,
            )}
          />
        )}
        <NodeContent house={house} isTinted={tint !== null} level={level} node={node} />
      </button>
      {level === "overview" && (isSelected || isFocus) ? (
        <OverviewCaption name={node.displayName} />
      ) : null}
      {hidden > 0 ? (
        <button
          aria-label={t("expand", { count: hidden, name: node.displayName })}
          className={cn(GENEALOGY_NODE_STYLES.expand, looks.expand)}
          onClick={() => {
            buttonRef.current?.focus();
            genealogy.onExpand(id);
          }}
          type="button"
        >
          <ChevronsDown aria-hidden className="size-3.5" />
          <span className="tabular-nums">{t("hidden", { count: hidden })}</span>
        </button>
      ) : null}
      <Handle
        className="opacity-0"
        isConnectable={false}
        position={Position.Bottom}
        type="source"
      />
    </div>
  );
}

function NodeContent({
  house,
  isTinted,
  level,
  node,
}: {
  house: Nullable<GraphGenealogyHouseMark>;
  isTinted: boolean;
  level: GenealogyZoomLevel;
  node: CharacterGraphNodeView;
}) {
  if (level === "overview") return null;
  const secondary = GENEALOGY_NODE_STYLES.secondary[isTinted ? "tinted" : "plain"];

  if (level === "exploration") {
    const shortName = toGenealogyShortName({
      displayName: node.displayName,
      houseName: house?.name ?? null,
    });

    return (
      <span
        aria-hidden
        className="relative flex size-full min-w-0 flex-col justify-center px-6 text-center"
      >
        <TruncatedText
          className={GENEALOGY_NODE_STYLES.name.exploration}
          lines={shortName.qualifier === null ? 2 : 1}
          text={shortName.name}
        />
        {shortName.qualifier === null ? null : (
          <TruncatedText
            className={cn("text-base leading-tight", secondary)}
            text={shortName.qualifier}
          />
        )}
      </span>
    );
  }

  return (
    <span aria-hidden className="relative flex size-full min-w-0 items-center gap-2.5 px-5">
      {node.displayMedia === null ? null : (
        <Avatar className="size-11 shrink-0 ring-1 ring-border">
          <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.thumb} />
          <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <TruncatedText
          className={GENEALOGY_NODE_STYLES.name.details}
          lines={2}
          text={node.displayName}
        />
        {house === null && !node.isFavorite ? null : (
          <span className={cn("flex min-w-0 items-center gap-1 text-xs leading-tight", secondary)}>
            {node.isFavorite ? (
              <UiIcon className="text-favorite" name="heart-fill" size={12} />
            ) : null}
            {house === null ? null : <span className="truncate">{house.name}</span>}
          </span>
        )}
      </span>
    </span>
  );
}

function OverviewCaption({ name }: { name: string }) {
  const zoom = useStore((state) => state.transform[2]);

  return (
    <span
      aria-hidden
      className={GENEALOGY_NODE_STYLES.caption}
      style={{ scale: 1 / Math.max(zoom, GENEALOGY_CAMERA.minZoom) }}
    >
      <TruncatedText lines={2} text={name} />
    </span>
  );
}

function toFrame({
  isFocus,
  isSide,
}: {
  isFocus: boolean;
  isSide: boolean;
}): keyof typeof GENEALOGY_NODE_STYLES.frame {
  if (isSide) return isFocus ? "sideFocus" : "side";
  return isFocus ? "focus" : "default";
}

function toTint({
  genealogy,
  isFocus,
  isHighlighted,
}: {
  genealogy: GraphGenealogyCanvas;
  isFocus: boolean;
  isHighlighted: boolean;
}): Nullable<string> {
  if (isHighlighted) {
    const tone = genealogy.activeBranch?.tone ?? null;
    return tone === null ? GENEALOGY_NODE_STYLES.tint.family : toGraphGenealogyHouseTone(tone).fill;
  }
  return isFocus ? GENEALOGY_NODE_STYLES.tint.focus : null;
}
