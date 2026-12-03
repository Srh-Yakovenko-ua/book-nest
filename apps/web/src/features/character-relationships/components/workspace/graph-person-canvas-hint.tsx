"use client";

import type { Nullable } from "@app/shared";

import { Info, Network, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { GraphPersonHintView } from "../../model/workspace/graph-person-hint-view";
import type { GraphPersonHint } from "../../model/workspace/graph-person-notices";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

const CANVAS_HINT = {
  card: {
    base: "items-start gap-x-3 rounded-xl py-2 pr-2 pl-3",
    body: "flex min-w-0 grow flex-wrap items-center gap-x-3 gap-y-1.5",
    compact: "w-full text-xs",
    icon: "mt-1 size-4 shrink-0",
    regular: "max-w-md text-sm",
    text: "min-w-0 grow basis-48 text-pretty",
    title: "basis-full leading-6 font-semibold",
  },
  chip: {
    base: "items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-xs",
    icon: "size-3.5 shrink-0",
    text: "min-w-0 text-pretty",
  },
  close:
    "relative rounded-full after:absolute after:-inset-2.5 after:rounded-full hover:bg-info/10 hover:text-info dark:hover:bg-info/15",
  message:
    "pointer-events-auto flex border border-info/25 bg-info-soft text-info shadow-soft animate-in fade-in duration-300 motion-reduce:animate-none",
  slot: {
    "bottom-center": "pointer-events-none absolute inset-x-3 top-3 z-10 flex",
    "top-left": "pointer-events-none absolute top-3 right-3 left-16 z-10 flex",
    "top-right": "pointer-events-none absolute top-3 right-16 left-3 z-10 flex",
  },
} as const satisfies {
  card: Record<"base" | "body" | "compact" | "icon" | "regular" | "text" | "title", string>;
  chip: Record<"base" | "icon" | "text", string>;
  close: string;
  message: string;
  slot: Record<GraphPersonControlsPosition, string>;
};

type GraphPersonCanvasHintProps = {
  hint: Nullable<GraphPersonHintView>;
  onDismiss: (hint: GraphPersonHint) => void;
  onShowPrimaryLines: () => void;
  railPosition: GraphPersonControlsPosition;
};

export function GraphPersonCanvasHint({
  hint,
  onDismiss,
  onShowPrimaryLines,
  railPosition,
}: GraphPersonCanvasHintProps) {
  const t = useTranslations("relationships.workspace.hints");

  return (
    <div className={CANVAS_HINT.slot[railPosition]} role="status">
      {hint?.kind === "select" ? (
        <p className={cn(CANVAS_HINT.message, CANVAS_HINT.chip.base)} data-graph-person-overlay>
          <Info aria-hidden className={CANVAS_HINT.chip.icon} />
          <span className={CANVAS_HINT.chip.text}>{t(`select.${hint.target}`)}</span>
          <CanvasHintCloseButton onClick={() => onDismiss("select")} />
        </p>
      ) : null}
      {hint?.kind === "dense" ? (
        <div
          className={cn(
            CANVAS_HINT.message,
            CANVAS_HINT.card.base,
            CANVAS_HINT.card[toCardLayout(railPosition)],
          )}
          data-graph-person-overlay
        >
          <Info aria-hidden className={CANVAS_HINT.card.icon} />
          <div className={CANVAS_HINT.card.body}>
            <p className={CANVAS_HINT.card.title}>{t("dense.title")}</p>
            <p className={CANVAS_HINT.card.text}>{t("dense.description")}</p>
            <Button onClick={onShowPrimaryLines} size="sm" type="button" variant="outline">
              <Network aria-hidden />
              {t("showPrimary")}
            </Button>
          </div>
          <CanvasHintCloseButton onClick={() => onDismiss("dense")} />
        </div>
      ) : null}
    </div>
  );
}

function CanvasHintCloseButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("relationships.workspace.hints");

  return (
    <Button
      aria-label={t("dismiss")}
      className={CANVAS_HINT.close}
      onClick={onClick}
      size="icon-xs"
      type="button"
      variant="ghost"
    >
      <X aria-hidden />
    </Button>
  );
}

function toCardLayout(railPosition: GraphPersonControlsPosition): "compact" | "regular" {
  return railPosition === "bottom-center" ? "compact" : "regular";
}
