import { describe, expect, it } from "vitest";

import {
  findStatusDefinition,
  isUnknownStatus,
  readingStatuses,
  seriesStatuses,
} from "./book-status";

describe("findStatusDefinition", () => {
  it("returns the matching definition for a known status code", () => {
    const definition = findStatusDefinition({ entries: seriesStatuses, value: "ongoing" });

    expect(definition).toMatchObject({ tone: "info", value: "ongoing" });
    expect(isUnknownStatus(definition)).toBe(false);
  });

  it("falls back to a neutral help icon for a code the list does not know", () => {
    const definition = findStatusDefinition({ entries: readingStatuses, value: "archived" });

    expect(definition).toMatchObject({ icon: "help-circle", tone: "neutral" });
    expect(definition.value).not.toBe("not_started");
    expect(isUnknownStatus(definition)).toBe(true);
  });

  it("treats the series status literally called unknown as a known status", () => {
    const definition = findStatusDefinition({ entries: seriesStatuses, value: "unknown" });

    expect(definition.value).toBe("unknown");
    expect(isUnknownStatus(definition)).toBe(false);
  });
});
