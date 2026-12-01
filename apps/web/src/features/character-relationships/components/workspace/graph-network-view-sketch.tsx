import { assertNever } from "@/lib/assert-never";

import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";

const SKETCH_STYLES = {
  box: "fill-card stroke-border",
  dot: "fill-primary",
  faint: "fill-muted-foreground/50",
  line: "stroke-muted-foreground/60",
} as const;

export function GraphNetworkViewSketch({ mode }: { mode: NetworkGrouping }) {
  return (
    <svg aria-hidden className="h-10 w-16 shrink-0" fill="none" viewBox="0 0 64 40">
      <SketchShapes mode={mode} />
    </svg>
  );
}

function SketchShapes({ mode }: { mode: NetworkGrouping }) {
  switch (mode) {
    case "components":
      return (
        <>
          <path
            className={SKETCH_STYLES.line}
            d="M8 10 L20 18 L10 30 M44 12 L56 22 L46 32 L44 12"
          />
          <circle className={SKETCH_STYLES.dot} cx="8" cy="10" r="3" />
          <circle className={SKETCH_STYLES.dot} cx="20" cy="18" r="3" />
          <circle className={SKETCH_STYLES.dot} cx="10" cy="30" r="3" />
          <circle className={SKETCH_STYLES.faint} cx="44" cy="12" r="3" />
          <circle className={SKETCH_STYLES.faint} cx="56" cy="22" r="3" />
          <circle className={SKETCH_STYLES.faint} cx="46" cy="32" r="3" />
        </>
      );
    case "group":
      return (
        <>
          <path className={SKETCH_STYLES.line} d="M22 20 L42 20" />
          <rect className={SKETCH_STYLES.box} height="24" rx="6" width="20" x="2" y="8" />
          <rect className={SKETCH_STYLES.box} height="24" rx="6" width="20" x="42" y="8" />
          <circle className={SKETCH_STYLES.dot} cx="9" cy="16" r="2.5" />
          <circle className={SKETCH_STYLES.dot} cx="15" cy="24" r="2.5" />
          <circle className={SKETCH_STYLES.faint} cx="49" cy="16" r="2.5" />
          <circle className={SKETCH_STYLES.faint} cx="55" cy="24" r="2.5" />
        </>
      );
    case "importance":
      return (
        <>
          <rect className={SKETCH_STYLES.box} height="10" rx="5" width="60" x="2" y="2" />
          <rect className={SKETCH_STYLES.box} height="10" rx="5" width="60" x="2" y="15" />
          <rect className={SKETCH_STYLES.box} height="10" rx="5" width="60" x="2" y="28" />
          <circle className={SKETCH_STYLES.dot} cx="32" cy="7" r="3" />
          <circle className={SKETCH_STYLES.dot} cx="22" cy="20" r="2.5" />
          <circle className={SKETCH_STYLES.dot} cx="42" cy="20" r="2.5" />
          <circle className={SKETCH_STYLES.faint} cx="14" cy="33" r="2" />
          <circle className={SKETCH_STYLES.faint} cx="32" cy="33" r="2" />
          <circle className={SKETCH_STYLES.faint} cx="50" cy="33" r="2" />
        </>
      );
    default:
      return assertNever(mode);
  }
}
