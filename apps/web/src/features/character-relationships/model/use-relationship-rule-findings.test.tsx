import { renderHook } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it } from "vitest";

import { Checkbox } from "@/components/ui/checkbox";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { CreateOrientation, RelationshipCreateDraft } from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";
import type {
  RelationshipRuleFindingView,
  RelationshipRuleVerdict,
} from "./relationship-rule-findings";

import {
  toEffectiveCreateEdgeSignature,
  toRelationshipCreateSemantics,
} from "./relationship-create-semantics";
import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";
import { useRelationshipRuleFindings } from "./use-relationship-rule-findings";

type DraftChange = Partial<RelationshipCreateDraft>;

const GERALT: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.geralt };
const CIRI: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.ciri };
const YENNEFER: RelationshipParticipant = { avatarUrl: null, ...RELATIONSHIP_FIXTURE.yennefer };
const PARENT_OF: DraftChange = { type: "biological_parent_of" };
const SERVER_FINDINGS: readonly RelationshipRuleFindingView[] = [
  { relationshipId: "rel-adoptive", rule: "mutual_parenthood", severity: "warning" },
  { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
];
const FINDING = {
  ancestor: { relationshipId: "rel-ancestor", rule: "parent_implies_ancestor", severity: "info" },
  cycle: { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
  mutual: { relationshipId: "rel-adoptive", rule: "mutual_parenthood", severity: "warning" },
  parent: { relationshipId: "rel-parent", rule: "mutual_biological_parent", severity: "block" },
} as const satisfies Record<string, RelationshipRuleFindingView>;
const VERDICT = {
  blockOverWarnings: {
    findings: [FINDING.mutual, FINDING.parent, FINDING.cycle],
    origin: "check",
    severity: "block",
  },
  hintsOnly: { findings: [FINDING.ancestor], origin: "check", severity: "info" },
  oneWarning: { findings: [FINDING.mutual], origin: "check", severity: "warning" },
  sameWarningsFromServer: {
    findings: [FINDING.cycle, FINDING.ancestor, FINDING.mutual],
    origin: "server",
    severity: "warning",
  },
  twoWarnings: { findings: [FINDING.mutual, FINDING.cycle], origin: "check", severity: "warning" },
} as const satisfies Record<string, RelationshipRuleVerdict>;
const PROBE = {
  confirmation: "Confirm the warnings",
  focusConfirmation: "Focus the confirmation",
  heading: "Rule notice",
  report: "Report",
  unrelated: "Unrelated",
} as const;

function ConfirmationProbe({ edgeSignature }: { edgeSignature: string }) {
  const { checkboxRef, focusConfirmation, toConfirmation } =
    useRelationshipRuleFindings(edgeSignature);
  const confirmation = toConfirmation(VERDICT.twoWarnings);
  return (
    <>
      <button onClick={focusConfirmation} type="button">
        {PROBE.focusConfirmation}
      </button>
      {confirmation === null ? null : (
        <Checkbox
          aria-label={PROBE.confirmation}
          checked={confirmation.isConfirmed}
          onCheckedChange={(checked) => confirmation.onConfirmedChange(checked === true)}
          ref={checkboxRef}
        />
      )}
    </>
  );
}

function renderConfirmedWarnings(signature: string) {
  const view = renderHook(
    ({ edgeSignature }: { edgeSignature: string }) => useRelationshipRuleFindings(edgeSignature),
    { initialProps: { edgeSignature: signature } },
  );
  act(() => view.result.current.toConfirmation(VERDICT.twoWarnings)?.onConfirmedChange(true));
  return view;
}

function renderReportedFindings(signature: string) {
  const view = renderHook(
    ({ edgeSignature }: { edgeSignature: string }) => useRelationshipRuleFindings(edgeSignature),
    { initialProps: { edgeSignature: signature } },
  );
  act(() => view.result.current.report(SERVER_FINDINGS));
  return view;
}

function RuleNoticeProbe({ edgeSignature }: { edgeSignature: string }) {
  const { headingRef, report, server } = useRelationshipRuleFindings(edgeSignature);
  return (
    <>
      <button onClick={() => report(SERVER_FINDINGS)} type="button">
        {PROBE.report}
      </button>
      <button type="button">{PROBE.unrelated}</button>
      {server === null ? null : (
        <h2 ref={headingRef} tabIndex={-1}>
          {PROBE.heading}
        </h2>
      )}
    </>
  );
}

function signatureOf(change: DraftChange, orientation: CreateOrientation = "forward"): string {
  const semantics = toRelationshipCreateSemantics({
    draft: {
      bookId: RELATIONSHIP_FIXTURE.book.id,
      customType: "",
      directionality: "symmetric",
      source: GERALT,
      target: CIRI,
      type: "biological_parent_of",
      ...change,
    },
    orientation,
  });
  if (semantics === null) throw new Error("The create draft is incomplete");
  return toEffectiveCreateEdgeSignature(semantics);
}

describe("useRelationshipRuleFindings", () => {
  it("has no server findings before the server answers", () => {
    const { result } = renderHook(() => useRelationshipRuleFindings(signatureOf(PARENT_OF)));

    expect(result.current.server).toBeNull();
  });

  it("holds the findings the server reported", () => {
    const { result } = renderReportedFindings(signatureOf(PARENT_OF));

    expect(result.current.server).toEqual(SERVER_FINDINGS);
  });

  it("keeps the server findings while the edge stays the same", () => {
    const { rerender, result } = renderReportedFindings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(PARENT_OF) });

    expect(result.current.server).toEqual(SERVER_FINDINGS);
  });

  it.each<{ change: DraftChange; name: string; orientation: CreateOrientation }>([
    { change: PARENT_OF, name: "the direction radio", orientation: "reverse" },
    { change: { type: "mentor_of" }, name: "the type", orientation: "forward" },
    { change: { ...PARENT_OF, target: YENNEFER }, name: "a participant", orientation: "forward" },
    {
      change: { ...PARENT_OF, bookId: RELATIONSHIP_FIXTURE.secondBook.id },
      name: "the book",
      orientation: "forward",
    },
  ])("P14 drops the server findings when $name changes", ({ change, orientation }) => {
    const { rerender, result } = renderReportedFindings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(change, orientation) });

    expect(result.current.server).toBeNull();
  });

  it("P14 does not bring the old findings back when the radio returns to forward", () => {
    const { rerender, result } = renderReportedFindings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(PARENT_OF, "reverse") });
    rerender({ edgeSignature: signatureOf(PARENT_OF) });

    expect(result.current.server).toBeNull();
  });

  it("P05 P14 keeps the server findings through a clean A/B swap that keeps the effective endpoints", () => {
    const { rerender, result } = renderReportedFindings(signatureOf(PARENT_OF));

    rerender({
      edgeSignature: signatureOf({ ...PARENT_OF, source: CIRI, target: GERALT }, "reverse"),
    });

    expect(result.current.server).toEqual(SERVER_FINDINGS);
  });

  it("drops the server findings on request", () => {
    const { result } = renderReportedFindings(signatureOf(PARENT_OF));

    act(() => result.current.clear());

    expect(result.current.server).toBeNull();
  });

  it("moves focus to the notice heading once the reported findings render", async () => {
    renderWithProviders(<RuleNoticeProbe edgeSignature={signatureOf(PARENT_OF)} />);

    await userEvent.click(screen.getByRole("button", { name: PROBE.report }));

    expect(screen.getByRole("heading", { name: PROBE.heading })).toHaveFocus();
  });

  it("does not pull focus back to the notice on a later render", async () => {
    const view = renderWithProviders(<RuleNoticeProbe edgeSignature={signatureOf(PARENT_OF)} />);
    await userEvent.click(screen.getByRole("button", { name: PROBE.report }));
    await userEvent.click(screen.getByRole("button", { name: PROBE.unrelated }));

    view.rerender(<RuleNoticeProbe edgeSignature={signatureOf(PARENT_OF)} />);

    expect(screen.getByRole("button", { name: PROBE.unrelated })).toHaveFocus();
  });
});

describe("useRelationshipRuleFindings confirmation", () => {
  it("asks for no confirmation without a verdict", () => {
    const { result } = renderHook(() => useRelationshipRuleFindings(signatureOf(PARENT_OF)));

    expect(result.current.toConfirmation(null)).toBeNull();
  });

  it.each([
    { name: "a block, even with warnings beside it", verdict: VERDICT.blockOverWarnings },
    { name: "hints alone", verdict: VERDICT.hintsOnly },
  ])("asks for no confirmation for $name", ({ verdict }) => {
    const { result } = renderHook(() => useRelationshipRuleFindings(signatureOf(PARENT_OF)));

    expect(result.current.toConfirmation(verdict)).toBeNull();
  });

  it("leaves the warnings unconfirmed until they are ticked", () => {
    const { result } = renderHook(() => useRelationshipRuleFindings(signatureOf(PARENT_OF)));

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(false);
  });

  it("confirms the warnings once they are ticked", () => {
    const { result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(true);
  });

  it("unconfirms the warnings when the tick is cleared", () => {
    const { result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    act(() => result.current.toConfirmation(VERDICT.twoWarnings)?.onConfirmedChange(false));

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(false);
  });

  it("keeps the confirmation when the server reports the same warnings in another order beside a hint", () => {
    const { result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    expect(result.current.toConfirmation(VERDICT.sameWarningsFromServer)?.isConfirmed).toBe(true);
  });

  it("unchecks the confirmation for a different set of warnings", () => {
    const { result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    expect(result.current.toConfirmation(VERDICT.oneWarning)?.isConfirmed).toBe(false);
  });

  it("keeps the confirmation while the edge stays the same", () => {
    const { rerender, result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(PARENT_OF) });

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(true);
  });

  it.each<{ change: DraftChange; name: string; orientation: CreateOrientation }>([
    { change: PARENT_OF, name: "the direction radio", orientation: "reverse" },
    { change: { ...PARENT_OF, target: YENNEFER }, name: "a participant", orientation: "forward" },
  ])("drops the confirmation when $name changes", ({ change, orientation }) => {
    const { rerender, result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(change, orientation) });

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(false);
  });

  it("does not bring the confirmation back when the radio returns to the confirmed edge", () => {
    const { rerender, result } = renderConfirmedWarnings(signatureOf(PARENT_OF));

    rerender({ edgeSignature: signatureOf(PARENT_OF, "reverse") });
    rerender({ edgeSignature: signatureOf(PARENT_OF) });

    expect(result.current.toConfirmation(VERDICT.twoWarnings)?.isConfirmed).toBe(false);
  });

  it("moves focus to the confirmation on request", async () => {
    renderWithProviders(<ConfirmationProbe edgeSignature={signatureOf(PARENT_OF)} />);

    await userEvent.click(screen.getByRole("button", { name: PROBE.focusConfirmation }));

    expect(screen.getByRole("checkbox", { name: PROBE.confirmation })).toHaveFocus();
  });
});
