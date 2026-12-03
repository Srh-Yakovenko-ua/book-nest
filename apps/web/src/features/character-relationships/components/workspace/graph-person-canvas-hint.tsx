"use client";

import type { Nullable } from "@app/shared";

import { Info, Network } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { GraphPersonHint } from "../../model/workspace/graph-person-notices";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

const CANVAS_HINT = {
  card: {
    base: "pointer-events-auto flex flex-wrap items-center rounded-xl border border-border bg-card/95 text-foreground shadow-soft backdrop-blur-sm animate-in fade-in duration-300 motion-reduce:animate-none",
    compact: "w-full gap-x-2 gap-y-1 px-3 py-2 text-xs",
    regular: "max-w-md gap-x-3 gap-y-2 py-2 pr-2 pl-3 text-sm",
  },
  chip: "pointer-events-auto flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-soft backdrop-blur-sm animate-in fade-in duration-300 motion-reduce:animate-none",
  slot: {
    "bottom-center": "pointer-events-none absolute inset-x-3 top-3 z-10 flex",
    "top-left": "pointer-events-none absolute top-3 right-3 left-16 z-10 flex",
    "top-right": "pointer-events-none absolute top-3 right-16 left-3 z-10 flex",
  },
  text: "min-w-0 grow basis-48 text-pretty",
} as const satisfies {
  card: Record<"base" | "compact" | "regular", string>;
  chip: string;
  slot: Record<GraphPersonControlsPosition, string>;
  text: string;
};

type GraphPersonCanvasHintProps = {
  hint: Nullable<GraphPersonHint>;
  onShowPrimaryLines: () => void;
  railPosition: GraphPersonControlsPosition;
};

export function GraphPersonCanvasHint({
  hint,
  onShowPrimaryLines,
  railPosition,
}: GraphPersonCanvasHintProps) {
  const t = useTranslations("relationships.workspace.hints");

  return (
    <div className={CANVAS_HINT.slot[railPosition]} role="status">
      {hint === "select" ? (
        <p className={CANVAS_HINT.chip} data-graph-person-overlay>
          <Info aria-hidden className="size-3.5 shrink-0" />
          {t("select")}
        </p>
      ) : null}
      {hint === "dense" ? (
        <div
          className={cn(CANVAS_HINT.card.base, CANVAS_HINT.card[toCardLayout(railPosition)])}
          data-graph-person-overlay
        >
          <p className={CANVAS_HINT.text}>{t("dense")}</p>
          <Button onClick={onShowPrimaryLines} size="sm" type="button" variant="outline">
            <Network aria-hidden />
            {t("showPrimary")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function toCardLayout(railPosition: GraphPersonControlsPosition): "compact" | "regular" {
  return railPosition === "bottom-center" ? "compact" : "regular";
}
