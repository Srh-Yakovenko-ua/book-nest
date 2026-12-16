export type RosterToolbar = "hidden" | "loading" | "ready";

type RosterToolbarInput = {
  baseTotal: number | undefined;
  hasActiveCriteria: boolean;
  hasLoadedRoster: boolean;
  hasRosterError: boolean;
  isEmptyBook: boolean;
};

export function rosterToolbarOf({
  baseTotal,
  hasActiveCriteria,
  hasLoadedRoster,
  hasRosterError,
  isEmptyBook,
}: RosterToolbarInput): RosterToolbar {
  if (isEmptyBook) return "hidden";
  if (hasLoadedRoster || hasActiveCriteria || hasRosterError) return "ready";
  if (baseTotal === undefined) return "loading";
  return baseTotal > 0 ? "ready" : "hidden";
}
