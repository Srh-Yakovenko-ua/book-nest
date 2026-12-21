import type { Nullable, TimelineColorKey } from "@app/shared";
import type { CSSProperties } from "react";

import { PALETTE_COLOR_STYLES } from "@/components/ui/palette-color";

const LINE_CHIP_TONES = {
  borderStrength: "45%",
} as const;

const NEUTRAL_LINE_TONE = {
  bg: "var(--muted)",
  border: "var(--border)",
  marker: "var(--muted-foreground)",
  text: "var(--muted-foreground)",
} as const;

export function lineChipStyle(colorKey: Nullable<TimelineColorKey>): CSSProperties {
  if (colorKey === null) {
    return {
      backgroundColor: NEUTRAL_LINE_TONE.bg,
      borderColor: NEUTRAL_LINE_TONE.border,
      color: NEUTRAL_LINE_TONE.text,
    };
  }
  const palette = PALETTE_COLOR_STYLES[colorKey];
  return {
    backgroundColor: palette.bg,
    borderColor: `color-mix(in oklab, ${palette.text} ${LINE_CHIP_TONES.borderStrength}, transparent)`,
    color: palette.text,
  };
}

export function lineMarkerColor(colorKey: Nullable<TimelineColorKey>): string {
  return colorKey === null ? NEUTRAL_LINE_TONE.marker : PALETTE_COLOR_STYLES[colorKey].marker;
}

export function markerStyle(colorKey: Nullable<TimelineColorKey>): CSSProperties {
  return { backgroundColor: lineMarkerColor(colorKey) };
}
