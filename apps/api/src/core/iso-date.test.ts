import { describe, expect, it } from "vitest";

import { pinProcessTimezone } from "../test/process-timezone.js";
import {
  addDaysToIsoDate,
  addDaysToUtcDay,
  daysBetweenIsoDates,
  daysBetweenUtcDays,
  parseIsoDate,
  toIsoDate,
  toIsoDateFromIsoString,
  toZonedCalendarDay,
  toZonedDayStart,
} from "./iso-date.js";

describe("toZonedDayStart", () => {
  it.each([
    { isoDate: "2026-03-29", start: "2026-03-28T22:00:00.000Z", timeZone: "Europe/Kyiv" },
    { isoDate: "2026-03-30", start: "2026-03-29T21:00:00.000Z", timeZone: "Europe/Kyiv" },
    { isoDate: "2026-10-26", start: "2026-10-25T22:00:00.000Z", timeZone: "Europe/Kyiv" },
  ])("starts $isoDate in $timeZone at local midnight", ({ isoDate, start, timeZone }) => {
    expect(toZonedDayStart({ isoDate, timeZone }).toISOString()).toBe(start);
  });

  it.each([
    { isoDate: "2026-04-24", start: "2026-04-23T22:00:00.000Z", timeZone: "Africa/Cairo" },
    { isoDate: "2026-09-06", start: "2026-09-06T04:00:00.000Z", timeZone: "America/Santiago" },
  ])(
    "starts $isoDate in $timeZone at 01:00 because the clocks skip midnight",
    ({ isoDate, start, timeZone }) => {
      expect(toZonedDayStart({ isoDate, timeZone }).toISOString()).toBe(start);
    },
  );
});

describe("iso-date", () => {
  it("round-trips a calendar date unchanged", () => {
    expect(toIsoDate(parseIsoDate("2000-05-15"))).toBe("2000-05-15");
  });

  it("pins a parsed date to UTC midnight", () => {
    expect(parseIsoDate("2000-05-15").toISOString()).toBe("2000-05-15T00:00:00.000Z");
  });

  it("preserves the calendar day for a UTC-midnight instant", () => {
    expect(toIsoDate(new Date("2000-05-15T00:00:00.000Z"))).toBe("2000-05-15");
  });

  describe("reading a calendar day out of an ISO string", () => {
    it("keeps a day-only string on its own day", () => {
      expect(toIsoDateFromIsoString("2026-08-05")).toBe("2026-08-05");
    });

    it("reads the UTC day out of an instant", () => {
      expect(toIsoDateFromIsoString("2026-08-05T00:00:00Z")).toBe("2026-08-05");
      expect(toIsoDateFromIsoString("2026-08-05T23:00:00-05:00")).toBe("2026-08-06");
    });
  });

  describe("with a server timezone west of UTC", () => {
    pinProcessTimezone("America/Los_Angeles");

    it("does not shift the calendar day when round-tripping", () => {
      expect(toIsoDate(parseIsoDate("2000-05-15"))).toBe("2000-05-15");
    });

    it("reads the same calendar day out of an ISO string as it does at UTC", () => {
      expect(toIsoDateFromIsoString("2000-05-15")).toBe("2000-05-15");
      expect(toIsoDateFromIsoString("2000-05-15T00:00:00Z")).toBe("2000-05-15");
    });

    it("keeps a UTC-midnight instant on the same calendar day", () => {
      expect(toIsoDate(new Date("2000-05-15T00:00:00.000Z"))).toBe("2000-05-15");
    });

    it("counts calendar days across a spring-forward transition", () => {
      expect(addDaysToIsoDate("2000-04-01", 3)).toBe("2000-04-04");
      expect(daysBetweenIsoDates({ endIsoDate: "2000-04-04", startIsoDate: "2000-04-01" })).toBe(3);
    });
  });

  describe("reading the calendar day an instant falls on in a time zone", () => {
    it("moves to the next day when the zone east of UTC has already passed midnight", () => {
      const day = toZonedCalendarDay({
        instant: new Date("2026-11-15T22:30:00.000Z"),
        timeZone: "Europe/Kyiv",
      });

      expect(day.toISOString()).toBe("2026-11-16T00:00:00.000Z");
    });

    it("stays on the previous day when the zone west of UTC has not reached midnight", () => {
      const day = toZonedCalendarDay({
        instant: new Date("2026-11-16T02:00:00.000Z"),
        timeZone: "America/New_York",
      });

      expect(day.toISOString()).toBe("2026-11-15T00:00:00.000Z");
    });
  });

  describe("calendar-day arithmetic on ISO date strings", () => {
    it("shifts a date forward and backward without touching the clock", () => {
      expect(addDaysToIsoDate("2026-07-30", 3)).toBe("2026-08-02");
      expect(addDaysToIsoDate("2026-08-02", -3)).toBe("2026-07-30");
    });

    it("counts whole days from the start date to the end date", () => {
      expect(daysBetweenIsoDates({ endIsoDate: "2026-08-02", startIsoDate: "2026-07-30" })).toBe(3);
    });

    it("returns a negative count when the end date precedes the start date", () => {
      expect(daysBetweenIsoDates({ endIsoDate: "2026-07-30", startIsoDate: "2026-08-02" })).toBe(
        -3,
      );
    });
  });

  describe("calendar-day arithmetic on UTC days", () => {
    const utc = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

    describe("Europe/Kyiv", () => {
      pinProcessTimezone("Europe/Kyiv");

      it("adds days to a UTC day across the spring clock change without leaving 00:00 UTC", () => {
        expect(addDaysToUtcDay({ day: utc("2026-03-25"), days: 7 }).toISOString()).toBe(
          "2026-04-01T00:00:00.000Z",
        );
      });

      it("subtracts days from a UTC day across the autumn clock change", () => {
        expect(addDaysToUtcDay({ day: utc("2026-11-10"), days: -30 }).toISOString()).toBe(
          "2026-10-11T00:00:00.000Z",
        );
      });

      it("snaps an instant to its UTC day before adding days", () => {
        const lateMorning = new Date("2026-03-29T10:00:00.000Z");

        expect(addDaysToUtcDay({ day: lateMorning, days: 1 }).toISOString()).toBe(
          "2026-03-30T00:00:00.000Z",
        );
      });
    });

    describe("Atlantic/Azores", () => {
      pinProcessTimezone("Atlantic/Azores");

      it("counts UTC days when the zone offset crosses zero", () => {
        expect(daysBetweenUtcDays({ end: utc("2026-04-01"), start: utc("2026-03-25") })).toBe(7);
        expect(daysBetweenUtcDays({ end: utc("2026-10-28"), start: utc("2026-10-20") })).toBe(8);
      });
    });

    describe("America/New_York", () => {
      pinProcessTimezone("America/New_York");

      it("counts an evening instant on its UTC day", () => {
        const eveningInstant = new Date("2026-11-15T22:30:00.000Z");

        expect(daysBetweenUtcDays({ end: eveningInstant, start: utc("2026-11-15") })).toBe(0);
      });
    });
  });
});
