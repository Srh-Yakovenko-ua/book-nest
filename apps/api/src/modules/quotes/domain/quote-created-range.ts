import { addDaysToIsoDate, toZonedDayStart } from "../../../core/iso-date.js";

export type QuoteCreatedRange = {
  before: Date | undefined;
  from: Date | undefined;
};

export function toQuoteCreatedRange({
  createdFrom,
  createdTo,
  timeZone,
}: {
  createdFrom: string | undefined;
  createdTo: string | undefined;
  timeZone: string;
}): QuoteCreatedRange {
  return {
    before:
      createdTo === undefined
        ? undefined
        : toZonedDayStart({ isoDate: addDaysToIsoDate(createdTo, 1), timeZone }),
    from:
      createdFrom === undefined ? undefined : toZonedDayStart({ isoDate: createdFrom, timeZone }),
  };
}
