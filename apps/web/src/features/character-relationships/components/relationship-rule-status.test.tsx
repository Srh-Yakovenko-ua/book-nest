import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type {
  RelationshipRuleFindingView,
  RelationshipRuleVerdict,
} from "../model/relationship-rule-findings";

import { RelationshipRuleStatus } from "./relationship-rule-status";

const rules = messages.relationships.editor.rules;

const FINDINGS = {
  ancestor: { relationshipId: "rel-ancestor", rule: "parent_implies_ancestor", severity: "info" },
  parent: { relationshipId: "rel-parent", rule: "mutual_biological_parent", severity: "block" },
  stepParent: {
    relationshipId: "rel-step-parent",
    rule: "biological_and_step_parent",
    severity: "warning",
  },
} as const satisfies Record<string, RelationshipRuleFindingView>;

const VERDICTS = {
  blockOverWarning: {
    findings: [FINDINGS.stepParent, FINDINGS.parent],
    origin: "check",
    severity: "block",
  },
  checkInfo: { findings: [FINDINGS.ancestor], origin: "check", severity: "info" },
  checkWarning: { findings: [FINDINGS.stepParent], origin: "check", severity: "warning" },
  serverWarning: { findings: [FINDINGS.stepParent], origin: "server", severity: "warning" },
} as const satisfies Record<string, RelationshipRuleVerdict>;

function showStatus(verdict: Nullable<RelationshipRuleVerdict>) {
  renderWithProviders(<RelationshipRuleStatus verdict={verdict} />);
}

describe("RelationshipRuleStatus", () => {
  it.each([
    { name: "no verdict", verdict: null },
    { name: "a block from the client check over a warning", verdict: VERDICTS.blockOverWarning },
    { name: "a warning from the server", verdict: VERDICTS.serverWarning },
  ])("keeps the status region mounted and empty for $name", ({ verdict }) => {
    showStatus(verdict);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("announces the warning title for a warning from the client check", () => {
    showStatus(VERDICTS.checkWarning);

    expect(within(screen.getByRole("status")).getByText(rules.warning.title)).toBeInTheDocument();
  });

  it("announces the info title for a hint from the client check", () => {
    showStatus(VERDICTS.checkInfo);

    expect(within(screen.getByRole("status")).getByText(rules.info.title)).toBeInTheDocument();
  });
});
