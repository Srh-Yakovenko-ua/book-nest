import type { CharacterRelationshipSafeDetailsView, SafeBookStateView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import {
  makeRelationshipBookState,
  makeRelationshipDetails,
  makeRelationshipEdge,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipPanelDetails } from "./relationship-panel-details";

type PanelSetup = {
  canRevealDescription?: boolean;
  details: CharacterRelationshipSafeDetailsView;
  historyStates?: readonly SafeBookStateView[];
  onRevealDescription?: (state: SafeBookStateView) => void;
};

const copy = messages.relationships;

const history = copy.details.history;

const EXPECTED = {
  ended: "Завершується: с. 120",
  introduced: "Починається: розд. 3, с. 41",
} as const;

const PERMANENT_KIN_TYPES = [
  "biological_parent_of",
  "biological_child_of",
  "sibling_of",
  "half_sibling_of",
  "twin_of",
  "ancestor_of",
  "descendant_of",
] as const;

const BOOK_DESCRIPTION = {
  first: "Ґеральт вимагає Право Несподіванки.",
  last: "Цірі тікає з Танедду.",
  second: "Ґеральт знаходить Цірі в Брокілоні.",
} as const;

const TIMELINE = [
  makeRelationshipBookState({
    bookTitle: "Останнє бажання",
    description: BOOK_DESCRIPTION.first,
    id: "state-1",
    intensity: "medium",
    partNumber: 1,
    status: "active",
  }),
  makeRelationshipBookState({
    bookTitle: "Меч призначення",
    description: BOOK_DESCRIPTION.second,
    id: "state-2",
    intensity: "medium",
    partNumber: 2,
    status: "ended",
  }),
  makeRelationshipBookState({
    bookTitle: "Час погорди",
    description: BOOK_DESCRIPTION.last,
    id: "state-3",
    intensity: "medium",
    partNumber: 4,
    status: "ended",
  }),
] as const;

const [FIRST_RECORD, SECOND_RECORD, LAST_RECORD] = TIMELINE;

const HIDDEN_DESCRIPTION: Record<"first" | "second", SafeBookStateView> = {
  first: { ...FIRST_RECORD, description: null, descriptionHidden: true },
  second: { ...SECOND_RECORD, description: null, descriptionHidden: true },
};

const BARE_RECORD = makeRelationshipBookState({
  bookTitle: RELATIONSHIP_FIXTURE.secondBook.title,
  description: null,
  id: "state-bare",
  intensity: "medium",
  partNumber: 2,
  status: "active",
});

const ANY_PART_LABEL = new RegExp(history.part.replace("{number}", String.raw`\d+`), "u");

const STATE_HEADING = { level: 4, name: copy.details.state } as const;

function bookRecord(bookTitle: string): HTMLElement {
  const record = screen
    .getAllByRole("listitem")
    .find((item) => within(item).queryByRole("heading", { level: 4, name: bookTitle }) !== null);
  if (record === undefined) throw new Error(`no history record for ${bookTitle}`);
  return record;
}

function partLabel(partNumber: number): string {
  return history.part.replace("{number}", String(partNumber));
}

function renderPanel({
  canRevealDescription = true,
  details,
  historyStates = details.history,
  onRevealDescription = vi.fn(),
}: PanelSetup) {
  return renderWithProviders(
    <RelationshipPanelDetails
      canRevealDescription={canRevealDescription}
      details={details}
      historyStates={historyStates}
      isTypeRevealPending={false}
      onRevealDescription={onRevealDescription}
      onRevealType={vi.fn()}
      revealPendingStateId={null}
      stateLabel={copy.details.state}
    />,
  );
}

function stateOnly(details: Partial<CharacterRelationshipSafeDetailsView>) {
  return { details: makeRelationshipDetails(details), historyStates: [] };
}

describe("RelationshipPanelDetails current state", () => {
  it.each(PERMANENT_KIN_TYPES)("does not announce the standard ongoing status of %s", (type) => {
    renderPanel(
      stateOnly({
        effectiveState: makeRelationshipBookState({ intensity: "high", status: "active" }),
        relationship: makeRelationshipEdge({ type }),
      }),
    );

    expect(screen.getByRole("heading", STATE_HEADING)).toBeInTheDocument();
    expect(screen.getByText(copy.intensities.high)).toBeInTheDocument();
    expect(screen.queryByText(copy.statuses.active)).not.toBeInTheDocument();
  });

  it.each([
    ["enemy_of", "conflict"],
    ["spouse_of", "family"],
    ["adoptive_parent_of", "family"],
  ] as const)("announces an ongoing %s relationship", (type, category) => {
    renderPanel(
      stateOnly({
        effectiveState: makeRelationshipBookState({ intensity: null, status: "active" }),
        relationship: makeRelationshipEdge({ category, type }),
      }),
    );

    expect(screen.getByRole("heading", STATE_HEADING)).toBeInTheDocument();
    expect(screen.getByText(copy.statuses.active)).toBeInTheDocument();
  });

  it.each([
    ["ended", copy.statuses.ended],
    ["unknown", copy.statuses.unknown],
    ["hidden", copy.statuses.hidden],
  ] as const)("keeps a real %s status of a permanent kin type", (status, label) => {
    renderPanel(
      stateOnly({
        effectiveState: makeRelationshipBookState({ intensity: null, status }),
        relationship: makeRelationshipEdge({ type: "biological_parent_of" }),
      }),
    );

    expect(screen.getByRole("heading", STATE_HEADING)).toBeInTheDocument();
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("leaves the section out when only the implied ongoing status of kin remains", () => {
    renderPanel(
      stateOnly({
        effectiveState: makeRelationshipBookState({ intensity: null, status: "active" }),
        relationship: makeRelationshipEdge({ type: "sibling_of" }),
      }),
    );

    expect(screen.queryByRole("heading", STATE_HEADING)).not.toBeInTheDocument();
  });

  it("leaves the section out without an effective state", () => {
    renderPanel(stateOnly({ effectiveState: null }));

    expect(screen.queryByRole("heading", STATE_HEADING)).not.toBeInTheDocument();
  });
});

describe("RelationshipPanelDetails history", () => {
  it("adds no history heading or placeholder without records", () => {
    renderPanel({ details: makeRelationshipDetails({ effectiveState: null, history: [] }) });

    expect(screen.queryByRole("heading", { name: history.bookHeading })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: history.timelineHeading }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: history.heading })).not.toBeInTheDocument();
    expect(screen.queryByText(history.empty)).not.toBeInTheDocument();
  });

  it("presents a single record as book information with part, positions and description", () => {
    const record = makeRelationshipBookState({
      bookTitle: RELATIONSHIP_FIXTURE.secondBook.title,
      endedPage: 120,
      introducedChapter: "3",
      introducedPage: 41,
      partNumber: 2,
    });
    renderPanel({
      details: makeRelationshipDetails({ effectiveState: record, history: [record] }),
    });

    expect(
      screen.getByRole("heading", { level: 3, name: history.bookHeading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: RELATIONSHIP_FIXTURE.secondBook.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(partLabel(2))).toBeInTheDocument();
    expect(screen.getByText(EXPECTED.introduced)).toBeInTheDocument();
    expect(screen.getByText(EXPECTED.ended)).toBeInTheDocument();
    expect(screen.getByText(RELATIONSHIP_FIXTURE.description)).toBeInTheDocument();
  });

  it("shows a value shared with the current state once and keeps the book's own value", () => {
    renderPanel({
      details: makeRelationshipDetails({
        effectiveState: makeRelationshipBookState({ intensity: "high", status: "ended" }),
      }),
      historyStates: [makeRelationshipBookState({ intensity: "low", status: "ended" })],
    });

    expect(screen.getAllByText(copy.statuses.ended)).toHaveLength(1);
    expect(screen.getAllByText(copy.intensities.high)).toHaveLength(1);
    expect(screen.getAllByText(copy.intensities.low)).toHaveLength(1);
  });

  it("lists several records as a relationship timeline in API order", () => {
    renderPanel({
      details: makeRelationshipDetails({ effectiveState: null, history: [...TIMELINE] }),
    });

    expect(
      screen.getByRole("heading", { level: 3, name: history.timelineHeading }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: history.bookHeading })).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { level: 4 }).map((heading) => heading.textContent),
    ).toEqual(["Останнє бажання", "Меч призначення", "Час погорди"]);
  });

  it("keeps each record's part, description and statuses even when they repeat", () => {
    renderPanel({
      details: makeRelationshipDetails({ effectiveState: LAST_RECORD, history: [...TIMELINE] }),
    });

    const first = within(bookRecord(FIRST_RECORD.bookTitle));
    expect(first.getByText(partLabel(1))).toBeInTheDocument();
    expect(first.getByText(BOOK_DESCRIPTION.first)).toBeInTheDocument();
    expect(first.getByText(copy.statuses.active)).toBeInTheDocument();
    const last = within(bookRecord(LAST_RECORD.bookTitle));
    expect(last.getByText(partLabel(4))).toBeInTheDocument();
    expect(last.getByText(BOOK_DESCRIPTION.last)).toBeInTheDocument();
    expect(last.getByText(copy.statuses.ended)).toBeInTheDocument();
    expect(last.getByText(copy.intensities.medium)).toBeInTheDocument();
  });

  it("does not announce the implied ongoing status inside the records of a kin type", () => {
    renderPanel({
      details: makeRelationshipDetails({
        effectiveState: SECOND_RECORD,
        history: [FIRST_RECORD, SECOND_RECORD],
        relationship: makeRelationshipEdge({ type: "biological_parent_of" }),
      }),
    });

    expect(screen.queryByText(copy.statuses.active)).not.toBeInTheDocument();
    expect(
      within(bookRecord(SECOND_RECORD.bookTitle)).getByText(copy.statuses.ended),
    ).toBeInTheDocument();
  });

  it("offers to reveal a hidden description and reports the record to reveal", async () => {
    const onRevealDescription = vi.fn<(state: SafeBookStateView) => void>();
    renderPanel({
      details: makeRelationshipDetails({
        effectiveState: null,
        history: [HIDDEN_DESCRIPTION.first, HIDDEN_DESCRIPTION.second],
      }),
      onRevealDescription,
    });

    const second = within(bookRecord(SECOND_RECORD.bookTitle));
    expect(second.getByText(history.descriptionHidden)).toBeInTheDocument();
    await userEvent.click(second.getByRole("button", { name: history.revealDescription }));

    expect(onRevealDescription).toHaveBeenCalledExactlyOnceWith(HIDDEN_DESCRIPTION.second);
  });

  it("points to the book context instead of a reveal when the scope cannot reveal", () => {
    renderPanel({
      canRevealDescription: false,
      details: makeRelationshipDetails({
        effectiveState: null,
        history: [HIDDEN_DESCRIPTION.first],
      }),
    });

    expect(screen.getByText(history.descriptionGlobal)).toBeInTheDocument();
    expect(screen.queryByText(history.descriptionHidden)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: history.revealDescription }),
    ).not.toBeInTheDocument();
  });
});

describe("RelationshipPanelDetails single book record", () => {
  const BOOK_TITLE_HEADING = { level: 4, name: RELATIONSHIP_FIXTURE.secondBook.title } as const;

  it("shows a record that only names its book as one line under a hidden heading", () => {
    renderPanel({
      details: makeRelationshipDetails({ effectiveState: BARE_RECORD, history: [BARE_RECORD] }),
    });

    expect(screen.getByRole("heading", { level: 3, name: history.bookHeading })).toHaveClass(
      "sr-only",
    );
    expect(screen.getByText(RELATIONSHIP_FIXTURE.secondBook.title)).toBeInTheDocument();
    expect(screen.getByText(partLabel(2))).toBeInTheDocument();
    expect(screen.queryByRole("heading", BOOK_TITLE_HEADING)).not.toBeInTheDocument();
  });

  it("names only the book in the compact line when it has no part number", () => {
    const record = { ...BARE_RECORD, partNumber: null };
    renderPanel({
      details: makeRelationshipDetails({ effectiveState: BARE_RECORD, history: [record] }),
    });

    expect(screen.getByText(RELATIONSHIP_FIXTURE.secondBook.title)).toBeInTheDocument();
    expect(screen.queryByText(ANY_PART_LABEL)).not.toBeInTheDocument();
  });

  it("shows a record without state values as one line when there is no current state", () => {
    const record = { ...BARE_RECORD, intensity: null, status: null };
    renderPanel({ details: makeRelationshipDetails({ effectiveState: null, history: [record] }) });

    expect(screen.getByText(RELATIONSHIP_FIXTURE.secondBook.title)).toBeInTheDocument();
    expect(screen.queryByRole("heading", BOOK_TITLE_HEADING)).not.toBeInTheDocument();
  });

  it("counts the implied ongoing status of kin as nothing to show", () => {
    const record = { ...BARE_RECORD, intensity: null };
    renderPanel({
      details: makeRelationshipDetails({
        effectiveState: null,
        history: [record],
        relationship: makeRelationshipEdge({ type: "biological_parent_of" }),
      }),
    });

    expect(screen.getByText(RELATIONSHIP_FIXTURE.secondBook.title)).toBeInTheDocument();
    expect(screen.queryByRole("heading", BOOK_TITLE_HEADING)).not.toBeInTheDocument();
  });

  it.each<{ detail: string; record: Partial<SafeBookStateView> }>([
    { detail: "a description", record: { description: RELATIONSHIP_FIXTURE.description } },
    { detail: "a hidden description", record: { descriptionHidden: true } },
    { detail: "an introduced position", record: { introducedPage: 41 } },
    { detail: "an ended position", record: { endedPage: 120 } },
    { detail: "a status other than the current one", record: { status: "ended" } },
    { detail: "an intensity other than the current one", record: { intensity: "high" } },
  ])("keeps the full book view for a record with $detail", ({ record }) => {
    renderPanel({
      details: makeRelationshipDetails({
        effectiveState: BARE_RECORD,
        history: [{ ...BARE_RECORD, ...record }],
      }),
    });

    expect(screen.getByRole("heading", BOOK_TITLE_HEADING)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: history.bookHeading })).not.toHaveClass(
      "sr-only",
    );
  });
});
