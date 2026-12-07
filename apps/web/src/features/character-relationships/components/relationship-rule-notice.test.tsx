import type {
  CharacterRelationshipListItemView,
  Nullable,
  RelationshipRuleSeverity,
} from "@app/shared";
import type { FormEvent } from "react";

import { createTranslator } from "next-intl";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type {
  RelationshipRuleFindingView,
  RelationshipRuleVerdictOrigin,
} from "../model/relationship-rule-findings";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipParticipant,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipRuleNotice } from "./relationship-rule-notice";

const rules = messages.relationships.editor.rules;

const translatePairTitle = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.pairTitles",
});

const translateFinding = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.rules.finding",
});

const translateWarning = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.rules.warning",
});

const CANDIDATE = messages.relationships.types.biological_parent_of;

const GERALT = makeRelationshipParticipant({ gender: "male" });
const CIRI = makeRelationshipParticipant({ ...RELATIONSHIP_FIXTURE.ciri, gender: "female" });

const RELATED_IDS = {
  ancestor: "rel-ancestor",
  masked: "rel-masked",
  missing: "rel-missing",
  parent: "rel-parent",
  stepParent: "rel-step-parent",
} as const;

const RELATED_ITEMS: CharacterRelationshipListItemView[] = [
  makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: RELATED_IDS.parent,
      source: CIRI,
      target: GERALT,
      type: "biological_parent_of",
    }),
  }),
  makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: RELATED_IDS.stepParent,
      source: GERALT,
      target: CIRI,
      type: "step_parent_of",
    }),
  }),
  makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: RELATED_IDS.ancestor,
      source: GERALT,
      target: CIRI,
      type: "ancestor_of",
    }),
  }),
  makeRelationshipListItem({
    relationship: makeMaskedRelationshipEdge({
      id: RELATED_IDS.masked,
      source: GERALT,
      target: CIRI,
    }),
  }),
];

const FINDINGS = {
  ancestor: {
    relationshipId: RELATED_IDS.ancestor,
    rule: "parent_implies_ancestor",
    severity: "info",
  },
  cycle: { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
  masked: { relationshipId: RELATED_IDS.masked, rule: "mutual_parenthood", severity: "warning" },
  missing: { relationshipId: RELATED_IDS.missing, rule: "mutual_parenthood", severity: "warning" },
  missingBlock: {
    relationshipId: RELATED_IDS.missing,
    rule: "mutual_biological_parent",
    severity: "block",
  },
  missingInfo: {
    relationshipId: RELATED_IDS.missing,
    rule: "parent_implies_ancestor",
    severity: "info",
  },
  parent: {
    relationshipId: RELATED_IDS.parent,
    rule: "mutual_biological_parent",
    severity: "block",
  },
  parentWarning: {
    relationshipId: RELATED_IDS.parent,
    rule: "mutual_parenthood",
    severity: "warning",
  },
  stepParent: {
    relationshipId: RELATED_IDS.stepParent,
    rule: "biological_and_step_parent",
    severity: "warning",
  },
  stepParentAgain: {
    relationshipId: RELATED_IDS.stepParent,
    rule: "mutual_parenthood",
    severity: "warning",
  },
  withheldRule: { relationshipId: RELATED_IDS.parent, rule: null, severity: "block" },
  withheldWarning: { relationshipId: RELATED_IDS.stepParent, rule: null, severity: "warning" },
} as const satisfies Record<string, RelationshipRuleFindingView>;

const PAIR_TITLES = {
  ancestor: translatePairTitle("ancestor_of"),
  sonAndMother: translatePairTitle("biological_child_of", { first: "male", second: "female" }),
  stepfatherAndStepdaughter: translatePairTitle("step_parent_of", {
    first: "male",
    second: "female",
  }),
} as const;

const REASONS = {
  ancestorInfo: translateFinding("info", { existing: PAIR_TITLES.ancestor }),
  cycle: translateFinding("lineageCycle", { candidate: CANDIDATE }),
  hiddenBlock: translateFinding("hidden", { severity: "block" }),
  hiddenWarning: translateFinding("hidden", { severity: "warning" }),
  parentBlock: translateFinding("block", {
    candidate: CANDIDATE,
    existing: PAIR_TITLES.sonAndMother,
  }),
  unnamedBlock: translateFinding("unnamed", { candidate: CANDIDATE, severity: "block" }),
  unnamedInfo: translateFinding("unnamed", { candidate: CANDIDATE, severity: "info" }),
  unnamedWarning: translateFinding("unnamed", { candidate: CANDIDATE, severity: "warning" }),
} as const;

function showNotice({
  blockTitle = rules.block.title,
  findings,
  isConfirmed = false,
  origin = "check",
  severity,
}: {
  blockTitle?: string;
  findings: readonly RelationshipRuleFindingView[];
  isConfirmed?: boolean;
  origin?: RelationshipRuleVerdictOrigin;
  severity: RelationshipRuleSeverity;
}) {
  const onConfirmedChange = vi.fn<(confirmed: boolean) => void>();
  const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
  renderWithProviders(
    <form onSubmit={onSubmit}>
      <RelationshipRuleNotice
        blockTitle={blockTitle}
        candidate={CANDIDATE}
        checkboxRef={createRef<HTMLButtonElement>()}
        confirmation={{
          checkboxId: "relationship-rule-confirmation",
          isConfirmed,
          labelId: "relationship-rule-confirmation-label",
          onConfirmedChange,
        }}
        headingRef={createRef<HTMLHeadingElement>()}
        reasonId="relationship-rule-reason"
        related={{ firstId: GERALT.id, items: RELATED_ITEMS }}
        verdict={{ findings, origin, severity }}
      />
    </form>,
  );
  return { onConfirmedChange, onSubmit };
}

function shownReasons(alert: HTMLElement): Nullable<string>[] {
  return within(alert)
    .getAllByRole("listitem")
    .map((reason) => reason.textContent);
}

function shownTitles(alert: HTMLElement): Nullable<string>[][] {
  return within(alert)
    .getAllByRole("definition")
    .map((definition) =>
      within(definition)
        .getAllByRole("strong")
        .map((title) => title.textContent),
    );
}

function textsOf(elements: readonly HTMLElement[]): Nullable<string>[] {
  return elements.map((element) => element.textContent);
}

describe("RelationshipRuleNotice: levels", () => {
  it.each([
    { blockTitle: rules.block.title, mode: "create" },
    { blockTitle: rules.block.saveTitle, mode: "edit" },
  ])("names the error alert after the $mode block title it is given", ({ blockTitle }) => {
    showNotice({ blockTitle, findings: [FINDINGS.parent], severity: "block" });

    expect(screen.getByRole("region", { name: blockTitle })).toBeInTheDocument();
  });

  it.each([
    { finding: FINDINGS.stepParent, severity: "warning", title: rules.warning.title },
    { finding: FINDINGS.ancestor, severity: "info", title: rules.info.title },
  ] as const)("names the $severity alert after its heading", ({ finding, severity, title }) => {
    showNotice({ findings: [finding], severity });

    expect(screen.getByRole("region", { name: title })).toBeInTheDocument();
  });

  it("shows only the error alert when a block sits among warnings and hints", () => {
    showNotice({
      findings: [FINDINGS.ancestor, FINDINGS.stepParent, FINDINGS.parent],
      severity: "block",
    });

    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region", { name: rules.block.title })).toBeInTheDocument();
    expect(
      screen.queryByText(PAIR_TITLES.stepfatherAndStepdaughter, { exact: false }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(REASONS.ancestorInfo)).not.toBeInTheDocument();
  });

  it("offers no confirmation when a block sits above the warnings", () => {
    showNotice({ findings: [FINDINGS.parent, FINDINGS.stepParent], severity: "block" });

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("puts the warning alert before the info alert whatever order the findings arrive in", () => {
    showNotice({ findings: [FINDINGS.ancestor, FINDINGS.stepParent], severity: "warning" });

    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([rules.warning.title, rules.info.title]);
  });

  it("keeps the confirmation in the warning alert and none in the info alert beside it", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.ancestor], severity: "warning" });

    expect(
      within(screen.getByRole("region", { name: rules.warning.title })).getByRole("checkbox", {
        name: rules.confirm,
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: rules.info.title })).queryByRole("checkbox"),
    ).not.toBeInTheDocument();
  });
});

describe("RelationshipRuleNotice: announcements", () => {
  it.each([
    { finding: FINDINGS.parent, origin: "check", reason: REASONS.parentBlock, severity: "block" },
    { finding: FINDINGS.parent, origin: "server", reason: REASONS.parentBlock, severity: "block" },
    {
      finding: FINDINGS.stepParent,
      origin: "server",
      reason: PAIR_TITLES.stepfatherAndStepdaughter,
      severity: "warning",
    },
    {
      finding: FINDINGS.ancestor,
      origin: "server",
      reason: REASONS.ancestorInfo,
      severity: "info",
    },
  ] as const)(
    "announces a $severity from the $origin through a live alert",
    ({ finding, origin, reason, severity }) => {
      showNotice({ findings: [finding], origin, severity });

      expect(screen.getByRole("alert")).toHaveTextContent(reason);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    },
  );

  it.each([
    {
      finding: FINDINGS.stepParent,
      reason: PAIR_TITLES.stepfatherAndStepdaughter,
      severity: "warning",
      title: rules.warning.title,
    },
    {
      finding: FINDINGS.ancestor,
      reason: REASONS.ancestorInfo,
      severity: "info",
      title: rules.info.title,
    },
  ] as const)(
    "shows a $severity from the client check with no live role of its own",
    ({ finding, reason, severity, title }) => {
      showNotice({ findings: [finding], severity });

      expect(screen.getByRole("region", { name: title })).toHaveTextContent(reason);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    },
  );

  it("keeps the confirmation outside the live announcement", () => {
    showNotice({ findings: [FINDINGS.stepParent], origin: "server", severity: "warning" });

    expect(within(screen.getByRole("alert")).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: rules.confirm })).toBeInTheDocument();
  });
});

describe("RelationshipRuleNotice: reasons", () => {
  it("explains a block with the related pair, gender-aware from the first character's side, and the candidate", () => {
    showNotice({ findings: [FINDINGS.parent], severity: "block" });

    expect(shownReasons(screen.getByRole("region", { name: rules.block.title }))).toEqual([
      REASONS.parentBlock,
    ]);
  });

  it("sets the existing relationship against the new one and notes the cycle", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.cycle], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(within(alert).getByText(translateWarning("lead", { count: 1 }))).toBeInTheDocument();
    expect(textsOf(within(alert).getAllByRole("term"))).toEqual([
      translateWarning("existing", { count: 1 }),
      translateWarning("candidate"),
    ]);
    expect(shownTitles(alert)).toEqual([[PAIR_TITLES.stepfatherAndStepdaughter], [CANDIDATE]]);
    expect(shownReasons(alert)).toEqual([REASONS.cycle]);
  });

  it("lists every existing relationship a warning points at under the plural lead and term", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.parentWarning], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(within(alert).getByText(translateWarning("lead", { count: 2 }))).toBeInTheDocument();
    expect(textsOf(within(alert).getAllByRole("term"))).toEqual([
      translateWarning("existing", { count: 2 }),
      translateWarning("candidate"),
    ]);
    expect(shownReasons(alert)).toEqual([
      PAIR_TITLES.stepfatherAndStepdaughter,
      PAIR_TITLES.sonAndMother,
    ]);
    expect(shownTitles(alert)).toEqual([
      [PAIR_TITLES.stepfatherAndStepdaughter, PAIR_TITLES.sonAndMother],
      [CANDIDATE],
    ]);
  });

  it("keeps a hidden relationship as a note beside the visible one it is set against", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.masked], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(shownTitles(alert)).toEqual([[PAIR_TITLES.stepfatherAndStepdaughter], [CANDIDATE]]);
    expect(shownReasons(alert)).toEqual([REASONS.hiddenWarning]);
  });

  it("keeps a warning about a hidden relationship alone as its single sentence", () => {
    showNotice({ findings: [FINDINGS.masked], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(shownReasons(alert)).toEqual([REASONS.hiddenWarning]);
    expect(within(alert).queryByRole("term")).not.toBeInTheDocument();
    expect(
      within(alert).queryByText(translateWarning("lead", { count: 1 })),
    ).not.toBeInTheDocument();
  });

  it("explains a similar existing relationship as info", () => {
    showNotice({ findings: [FINDINGS.ancestor], severity: "info" });

    expect(shownReasons(screen.getByRole("region", { name: rules.info.title }))).toEqual([
      REASONS.ancestorInfo,
    ]);
  });

  it("names only the candidate for a lineage cycle, with no related pair", () => {
    showNotice({ findings: [FINDINGS.cycle], severity: "warning" });

    expect(shownReasons(screen.getByRole("region"))).toEqual([REASONS.cycle]);
  });

  it.each([
    {
      finding: FINDINGS.withheldRule,
      name: "the server withholds the rule",
      reason: REASONS.hiddenBlock,
      severity: "block",
    },
    {
      finding: FINDINGS.withheldWarning,
      name: "the server withholds the rule of a warning about a visible relationship",
      reason: REASONS.hiddenWarning,
      severity: "warning",
    },
    {
      finding: FINDINGS.masked,
      name: "the related relationship is masked",
      reason: REASONS.hiddenWarning,
      severity: "warning",
    },
  ] as const)(
    "shows the hidden sentence for its severity when $name",
    ({ finding, reason, severity }) => {
      showNotice({ findings: [finding], severity });

      expect(shownReasons(screen.getByRole("region"))).toEqual([reason]);
    },
  );

  it("names the candidate in a warning, not the hidden type, while the related relationship is missing from the pair list", () => {
    showNotice({ findings: [FINDINGS.missing], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(shownReasons(alert)).toEqual([
      `Зв’язок «${CANDIDATE}» може суперечити іншому зв’язку між ними.`,
    ]);
    expect(within(alert).queryByText(REASONS.hiddenWarning)).not.toBeInTheDocument();
  });

  it.each([
    { finding: FINDINGS.missingBlock, reason: REASONS.unnamedBlock, severity: "block" },
    { finding: FINDINGS.missingInfo, reason: REASONS.unnamedInfo, severity: "info" },
  ] as const)(
    "names the candidate in a $severity, not the hidden type, while the related relationship is missing from the pair list",
    ({ finding, reason, severity }) => {
      showNotice({ findings: [finding], severity });

      expect(shownReasons(screen.getByRole("region"))).toEqual([reason]);
    },
  );

  it("keeps a relationship missing from the pair list out of the existing ones and among the notes", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.missing], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(within(alert).getByText(translateWarning("lead", { count: 1 }))).toBeInTheDocument();
    expect(shownTitles(alert)).toEqual([[PAIR_TITLES.stepfatherAndStepdaughter], [CANDIDATE]]);
    expect(shownReasons(alert)).toEqual([REASONS.unnamedWarning]);
  });

  it("never names the pair of a relationship whose rule the server withholds", () => {
    showNotice({ findings: [FINDINGS.withheldRule], severity: "block" });

    expect(screen.queryByText(PAIR_TITLES.sonAndMother, { exact: false })).not.toBeInTheDocument();
  });

  it("names a relationship once when two rules point at it", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.stepParentAgain], severity: "warning" });

    const alert = screen.getByRole("region", { name: rules.warning.title });
    expect(within(alert).getByText(translateWarning("lead", { count: 1 }))).toBeInTheDocument();
    expect(shownTitles(alert)).toEqual([[PAIR_TITLES.stepfatherAndStepdaughter], [CANDIDATE]]);
  });

  it("shows an identical hidden sentence once for two hidden relationships", () => {
    showNotice({ findings: [FINDINGS.masked, FINDINGS.withheldWarning], severity: "warning" });

    expect(shownReasons(screen.getByRole("region", { name: rules.warning.title }))).toEqual([
      REASONS.hiddenWarning,
    ]);
  });
});

describe("RelationshipRuleNotice: confirmation", () => {
  it("offers a single confirmation for several warnings", () => {
    showNotice({ findings: [FINDINGS.stepParent, FINDINGS.cycle], severity: "warning" });

    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: rules.confirm })).toBeInTheDocument();
  });

  it("leaves the confirmation unchecked until it is confirmed", () => {
    showNotice({ findings: [FINDINGS.stepParent], severity: "warning" });

    expect(screen.getByRole("checkbox", { name: rules.confirm })).not.toBeChecked();
  });

  it("shows the confirmation checked once it is confirmed", () => {
    showNotice({ findings: [FINDINGS.stepParent], isConfirmed: true, severity: "warning" });

    expect(screen.getByRole("checkbox", { name: rules.confirm })).toBeChecked();
  });

  it.each([
    { from: "unchecked", isConfirmed: false, next: true },
    { from: "checked", isConfirmed: true, next: false },
  ])(
    "reports a tick from $from as $next without submitting the form",
    async ({ isConfirmed, next }) => {
      const { onConfirmedChange, onSubmit } = showNotice({
        findings: [FINDINGS.stepParent],
        isConfirmed,
        severity: "warning",
      });

      await userEvent.click(screen.getByRole("checkbox", { name: rules.confirm }));

      expect(onConfirmedChange).toHaveBeenCalledExactlyOnceWith(next);
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

  it("describes the confirmation with the warning reasons", () => {
    showNotice({ findings: [FINDINGS.stepParent], severity: "warning" });

    const checkbox = screen.getByRole("checkbox", { name: rules.confirm });
    expect(checkbox).toHaveAccessibleDescription(
      expect.stringContaining(PAIR_TITLES.stepfatherAndStepdaughter),
    );
    expect(checkbox).toHaveAccessibleDescription(expect.stringContaining(CANDIDATE));
  });
});
