import { describe, expect, it } from "vitest";

import { toQuoteCreatedRange } from "./quote-created-range.js";

const KYIV = "Europe/Kyiv";

describe("toQuoteCreatedRange", () => {
  it.each([
    {
      before: "2026-03-29T21:00:00.000Z",
      day: "2026-03-29",
      from: "2026-03-28T22:00:00.000Z",
      title: "the 23-hour day the clocks go forward",
    },
    {
      before: "2026-10-25T22:00:00.000Z",
      day: "2026-10-25",
      from: "2026-10-24T21:00:00.000Z",
      title: "the 25-hour day the clocks go back",
    },
  ])("covers exactly $title in Kyiv", ({ before, day, from }) => {
    const range = toQuoteCreatedRange({ createdFrom: day, createdTo: day, timeZone: KYIV });

    expect(range.from?.toISOString()).toBe(from);
    expect(range.before?.toISOString()).toBe(before);
  });

  it("leaves a missing border open", () => {
    expect(
      toQuoteCreatedRange({ createdFrom: "2026-05-01", createdTo: undefined, timeZone: KYIV }),
    ).toEqual({ before: undefined, from: new Date("2026-04-30T21:00:00.000Z") });
    expect(
      toQuoteCreatedRange({ createdFrom: undefined, createdTo: "2026-05-01", timeZone: KYIV }),
    ).toEqual({ before: new Date("2026-05-01T21:00:00.000Z"), from: undefined });
  });
});
