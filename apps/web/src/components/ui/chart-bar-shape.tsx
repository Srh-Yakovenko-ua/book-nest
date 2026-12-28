"use client";

import type { BarShapeProps } from "recharts";

import { DefaultZIndexes, Rectangle, ZIndexLayer } from "recharts";

const RING_WIDTH = 2;

const ACTIVE_RINGS = [
  { color: "var(--card)", inset: RING_WIDTH / 2, slot: "chart-bar-gap" },
  { color: "var(--foreground)", inset: RING_WIDTH * 1.5, slot: "chart-bar-outline" },
] as const;

type ChartBarShapeProps = BarShapeProps & {
  cornerRadius: number;
  isOutlined: boolean;
};

export function ChartBarShape({ cornerRadius, isOutlined, ...bar }: ChartBarShapeProps) {
  return (
    <>
      <Rectangle {...bar} />
      {isOutlined && bar.height > 0 ? (
        <ZIndexLayer zIndex={DefaultZIndexes.activeBar}>
          {ACTIVE_RINGS.map((ring) => (
            <Rectangle
              data-slot={ring.slot}
              fill="none"
              height={bar.height + ring.inset * 2}
              isAnimationActive={false}
              key={ring.slot}
              pointerEvents="none"
              radius={cornerRadius}
              stroke={ring.color}
              strokeWidth={RING_WIDTH}
              width={bar.width + ring.inset * 2}
              x={bar.x - ring.inset}
              y={bar.y - ring.inset}
            />
          ))}
        </ZIndexLayer>
      ) : null}
    </>
  );
}
