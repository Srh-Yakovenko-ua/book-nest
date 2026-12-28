import { Bar, BarChart } from "recharts";
import { describe, expect, it } from "vitest";

import { renderWithProviders } from "@/test-utils";

import { ChartBarShape } from "./chart-bar-shape";

const POINTS = [
  { key: "first", value: 40 },
  { key: "empty", value: 0 },
  { key: "last", value: 80 },
];

function outlinesFor(outlinedKey: null | string): number {
  renderWithProviders(
    <BarChart data={POINTS} height={200} width={300}>
      <Bar
        dataKey="value"
        isAnimationActive={false}
        shape={(bar) => (
          <ChartBarShape
            {...bar}
            cornerRadius={4}
            isOutlined={POINTS[bar.originalDataIndex]?.key === outlinedKey}
          />
        )}
      />
    </BarChart>,
  );
  return document.querySelectorAll('[data-slot="chart-bar-outline"]').length;
}

describe("ChartBarShape", () => {
  it("leaves every bar without an outline when none is active", () => {
    expect(outlinesFor(null)).toBe(0);
  });

  it.each(["first", "last"])("outlines only the active bar: %s", (key) => {
    expect(outlinesFor(key)).toBe(1);
  });

  it("draws no outline around a bar without height", () => {
    expect(outlinesFor("empty")).toBe(0);
  });
});
