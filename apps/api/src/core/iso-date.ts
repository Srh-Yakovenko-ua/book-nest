import type { Nullable } from "@app/shared";

import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime, toDate } from "date-fns-tz";

const UTC_TIME_ZONE = "UTC";
const ISO_DATE_FORMAT = "yyyy-MM-dd";

export function addDaysToIsoDate(isoDate: string, days: number): string {
  return format(addDays(parseISO(isoDate), days), ISO_DATE_FORMAT);
}

export function addDaysToUtcDay({ day, days }: { day: Date; days: number }): Date {
  return parseIsoDate(addDaysToIsoDate(toIsoDate(day), days));
}

export function daysBetweenIsoDates({
  endIsoDate,
  startIsoDate,
}: {
  endIsoDate: string;
  startIsoDate: string;
}): number {
  return differenceInCalendarDays(parseISO(endIsoDate), parseISO(startIsoDate));
}

export function daysBetweenUtcDays({ end, start }: { end: Date; start: Date }): number {
  return daysBetweenIsoDates({ endIsoDate: toIsoDate(end), startIsoDate: toIsoDate(start) });
}

export function parseIsoDate(value: string): Date {
  return toZonedDayStart({ isoDate: value, timeZone: UTC_TIME_ZONE });
}

export function startOfUtcDay(date: Date): Date {
  return parseIsoDate(toIsoDate(date));
}

export function toCreateDate(value: Nullable<string> | undefined): Nullable<Date> {
  return value === undefined || value === null ? null : parseIsoDate(value);
}

export function toIsoDate(date: Date): string {
  return formatInTimeZone(date, UTC_TIME_ZONE, ISO_DATE_FORMAT);
}

export function toIsoDateFromIsoString(value: string): string {
  return toIsoDate(toDate(value, { timeZone: UTC_TIME_ZONE }));
}

export function toNullableIsoDate(value: Nullable<Date>): Nullable<string> {
  return value === null ? null : toIsoDate(value);
}

export function toNullableIsoDateTime(value: Nullable<Date>): Nullable<string> {
  return value === null ? null : value.toISOString();
}

export function toUpdateDate(value: Nullable<string> | undefined): Nullable<Date> | undefined {
  return value === undefined || value === null ? value : parseIsoDate(value);
}

export function toZonedCalendarDay({
  instant,
  timeZone,
}: {
  instant: Date;
  timeZone: string;
}): Date {
  return parseIsoDate(toZonedIsoDate({ instant, timeZone }));
}

export function toZonedDayStart({
  isoDate,
  timeZone,
}: {
  isoDate: string;
  timeZone: string;
}): Date {
  const midnight = fromZonedTime(`${isoDate}T00:00:00.000`, timeZone);
  const isMidnightSkipped = toZonedIsoDate({ instant: midnight, timeZone }) !== isoDate;
  return isMidnightSkipped ? fromZonedTime(`${isoDate}T01:00:00.000`, timeZone) : midnight;
}

export function toZonedIsoDate({ instant, timeZone }: { instant: Date; timeZone: string }): string {
  return formatInTimeZone(instant, timeZone, ISO_DATE_FORMAT);
}
