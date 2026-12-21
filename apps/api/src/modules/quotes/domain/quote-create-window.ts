import { QUOTE_CREATE_INTENT_POLICY } from "@app/shared";
import { add, isAfter, parseISO } from "date-fns";

type QuoteCreateWindow = {
  expiresAt: Date;
  issuedAt: Date;
};

export function isQuoteCreateWindowOpen({
  now,
  window,
}: {
  now: Date;
  window: QuoteCreateWindow;
}): boolean {
  const latestIssuedAt = add(now, QUOTE_CREATE_INTENT_POLICY.futureSkew);
  return !isAfter(now, window.expiresAt) && !isAfter(window.issuedAt, latestIssuedAt);
}

export function toQuoteCreateWindow(issuedAt: string): QuoteCreateWindow {
  const issuedAtInstant = parseISO(issuedAt);
  return {
    expiresAt: add(issuedAtInstant, QUOTE_CREATE_INTENT_POLICY.lifetime),
    issuedAt: issuedAtInstant,
  };
}
