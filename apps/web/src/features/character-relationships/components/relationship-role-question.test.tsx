import type { Nullable } from "@app/shared";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type {
  CreateOrientation,
  RelationshipRolePair,
} from "../model/relationship-create-semantics";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { toEffectiveCreateEndpoints } from "../model/relationship-create-semantics";
import { RelationshipRoleQuestion } from "./relationship-role-question";

const roleCopy = messages.relationships.editor.role;

const translateRole = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.role",
});

const translatePairTitle = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.pairTitles",
});

const SHOWN_PREVIEW = { ignore: "[aria-live]", selector: "p" } as const;

const SUZERAIN = "Сюзерен";

const SWORN_SISTERS = "Присяжні сестри";

const ROLE_ERROR_ID = "relationship-role-error";

const AEGON: RelationshipParticipant = {
  avatarUrl: null,
  gender: "male",
  id: "aegon-i-targaryen",
  name: "Aegon I Targaryen",
};

const RHAENYRA: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "rhaenyra-targaryen",
  name: "Rhaenyra Targaryen",
};

const RHAENYS: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "rhaenys-targaryen",
  name: "Rhaenys Targaryen",
};

const ALICENT: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "alicent-hightower",
  name: "Alicent Hightower",
};

const DAEMON: RelationshipParticipant = {
  avatarUrl: null,
  gender: "male",
  id: "daemon-targaryen",
  name: "Daemon Targaryen",
};

const VISENYA: RelationshipParticipant = {
  avatarUrl: null,
  gender: "unknown",
  id: "visenya-targaryen",
  name: "Visenya Targaryen",
};

const DAENERYS: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "daenerys-targaryen",
  name: "Daenerys Stormborn of House Targaryen, the First of Her Name, Queen of the Andals and the First Men, Breaker of Chains and Mother of Dragons",
};

const ANCESTRY: RelationshipRolePair = {
  customType: "",
  directionality: "directed",
  source: AEGON,
  target: RHAENYRA,
  type: "ancestor_of",
};

const SIBLINGS: RelationshipRolePair = {
  customType: "",
  directionality: "symmetric",
  source: RHAENYS,
  target: AEGON,
  type: "sibling_of",
};

const SIBLING_TITLE = translatePairTitle("sibling_of", { first: "female", second: "male" });

const SIBLINGS_SUMMARY = translateRole("pairSummary", {
  first: RHAENYS.name,
  second: AEGON.name,
  title: SIBLING_TITLE.toLocaleLowerCase("uk"),
});

const QUESTIONS: { pair: RelationshipRolePair; question: string }[] = [
  { pair: ANCESTRY, question: roleCopy.types.ancestor_of.question },
  { pair: { ...ANCESTRY, type: "distrusts" }, question: roleCopy.types.distrusts.question },
  {
    pair: { ...ANCESTRY, customType: SUZERAIN, type: "custom" },
    question: translateRole("customQuestion", { type: SUZERAIN }),
  },
];

const ANCESTRY_SUMMARIES = [
  {
    chosen: AEGON,
    summary: translateRole.markup("types.ancestor_of.summary", {
      source: AEGON.name,
      strong: keepChunks,
      target: RHAENYRA.name,
    }),
  },
  {
    chosen: RHAENYRA,
    summary: translateRole.markup("types.ancestor_of.summary", {
      source: RHAENYRA.name,
      strong: keepChunks,
      target: AEGON.name,
    }),
  },
];

const GENDERED_SUMMARIES: {
  chosen: RelationshipParticipant;
  emphasis: string;
  pair: RelationshipRolePair;
  summary: string;
}[] = [
  {
    chosen: RHAENYRA,
    emphasis: "наставницею",
    pair: { ...ANCESTRY, source: RHAENYRA, target: DAEMON, type: "mentor_of" },
    summary: "Rhaenyra Targaryen є наставницею Daemon Targaryen",
  },
  {
    chosen: RHAENYRA,
    emphasis: "ученицею",
    pair: { ...ANCESTRY, source: RHAENYRA, target: DAEMON, type: "student_of" },
    summary: "Rhaenyra Targaryen є ученицею Daemon Targaryen",
  },
  {
    chosen: DAEMON,
    emphasis: "наставником",
    pair: { ...ANCESTRY, source: RHAENYRA, target: DAEMON, type: "mentor_of" },
    summary: "Daemon Targaryen є наставником Rhaenyra Targaryen",
  },
  {
    chosen: VISENYA,
    emphasis: "наставником",
    pair: { ...ANCESTRY, source: VISENYA, target: DAEMON, type: "mentor_of" },
    summary: "Visenya Targaryen є наставником Daemon Targaryen",
  },
];

const STEP_PARENTS = [
  { stepChild: "падчерка", stepParent: ALICENT, stepParentRole: "мачуха" },
  { stepChild: "пасинок", stepParent: DAEMON, stepParentRole: "вітчим" },
  { stepChild: "пасинок чи падчерка", stepParent: VISENYA, stepParentRole: "вітчим чи мачуха" },
] as const;

const KIN_TYPES = [
  "adoptive_child_of",
  "adoptive_parent_of",
  "biological_child_of",
  "biological_parent_of",
  "step_child_of",
  "step_parent_of",
] as const;

const PARENTHOOD: RelationshipRolePair = {
  customType: "",
  directionality: "directed",
  source: RHAENYRA,
  target: AEGON,
  type: "biological_parent_of",
};

const PARENTHOOD_ANSWERS = [
  {
    description: `${AEGON.name} — син`,
    name: `${RHAENYRA.name} — мати`,
    summary: translateRole.markup("kinSummary", {
      role: "мати",
      source: RHAENYRA.name,
      strong: keepChunks,
      target: AEGON.name,
    }),
  },
  {
    description: `${RHAENYRA.name} — донька`,
    name: `${AEGON.name} — батько`,
    summary: translateRole.markup("kinSummary", {
      role: "батько",
      source: AEGON.name,
      strong: keepChunks,
      target: RHAENYRA.name,
    }),
  },
];

function keepChunks(chunks: string): string {
  return chunks;
}

function kinOption(name: string): HTMLElement {
  return screen.getByRole("radio", { name });
}

function nameOption(participant: RelationshipParticipant): HTMLElement {
  return screen.getByRole("radio", { name: participant.name });
}

function previewReading(summary: string) {
  return (_: string, element: Nullable<Element>) => element?.textContent === summary;
}

function RoleQuestionHarness({
  errorId = null,
  onRoleChange,
  pair,
}: {
  errorId?: Nullable<string>;
  onRoleChange?: (role: CreateOrientation) => void;
  pair: RelationshipRolePair;
}) {
  const [role, setRole] = useState<Nullable<CreateOrientation>>(null);
  return (
    <RelationshipRoleQuestion
      committedCustomName={pair.customType}
      errorId={errorId}
      groupRef={null}
      onRoleChange={(next) => {
        setRole(next);
        onRoleChange?.(next);
      }}
      pair={pair}
      questionId="relationship-role-question"
      role={role}
    />
  );
}

function savedAncestor(role: CreateOrientation): string {
  return toEffectiveCreateEndpoints({
    directionality: "directed",
    orientation: role,
    participantA: AEGON,
    participantB: RHAENYRA,
  }).source.name;
}

describe("RelationshipRoleQuestion", () => {
  it.each(QUESTIONS)("asks «$question» as the name of the role choice", ({ pair, question }) => {
    renderWithProviders(<RoleQuestionHarness pair={pair} />);

    expect(screen.getByRole("radiogroup", { name: question })).toBeInTheDocument();
  });

  it("offers exactly the two characters by name as the answers", () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    const answers = within(
      screen.getByRole("radiogroup", { name: roleCopy.types.ancestor_of.question }),
    );
    expect(answers.getAllByRole("radio")).toHaveLength(2);
    expect(answers.getByRole("radio", { name: AEGON.name })).toBeInTheDocument();
    expect(answers.getByRole("radio", { name: RHAENYRA.name })).toBeInTheDocument();
  });

  it("starts with neither character chosen", () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    expect(nameOption(AEGON)).not.toBeChecked();
    expect(nameOption(RHAENYRA)).not.toBeChecked();
  });

  it("reaches the first name with Tab without choosing it", async () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    await userEvent.tab();

    expect(nameOption(AEGON)).toHaveFocus();
    expect(nameOption(AEGON)).not.toBeChecked();
  });

  it.each(ANCESTRY_SUMMARIES)(
    "sums up «$summary» under the answers only once that name is chosen",
    async ({ chosen, summary }) => {
      renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);
      expect(screen.queryByText(previewReading(summary), SHOWN_PREVIEW)).not.toBeInTheDocument();

      await userEvent.click(nameOption(chosen));

      expect(screen.getByText(previewReading(summary), SHOWN_PREVIEW)).toBeInTheDocument();
    },
  );

  it("emphasises the role word of the chosen answer in the preview", async () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);
    expect(screen.queryByRole("strong")).not.toBeInTheDocument();

    await userEvent.click(nameOption(AEGON));

    expect(screen.getByRole("strong")).toHaveTextContent(/^предком$/);
  });

  it.each(GENDERED_SUMMARIES)(
    "reads «$summary» with «$emphasis» emphasised once $chosen.name is chosen",
    async ({ chosen, emphasis, pair, summary }) => {
      renderWithProviders(<RoleQuestionHarness pair={pair} />);

      await userEvent.click(nameOption(chosen));

      const preview = screen.getByText(previewReading(summary), SHOWN_PREVIEW);
      expect(within(preview).getByRole("strong")).toHaveTextContent(new RegExp(`^${emphasis}$`));
    },
  );

  it("marks only the chosen character", async () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    await userEvent.click(nameOption(RHAENYRA));

    expect(nameOption(RHAENYRA)).toBeChecked();
    expect(nameOption(AEGON)).not.toBeChecked();
  });

  it.each([AEGON, RHAENYRA])(
    "saves $name as the ancestor once that name is chosen",
    async (ancestor) => {
      const onRoleChange = vi.fn<(role: CreateOrientation) => void>();
      renderWithProviders(<RoleQuestionHarness onRoleChange={onRoleChange} pair={ANCESTRY} />);

      await userEvent.click(nameOption(ancestor));

      expect(onRoleChange.mock.calls.map(([role]) => savedAncestor(role))).toEqual([ancestor.name]);
    },
  );

  it("sums up a custom type by the name the author typed", async () => {
    renderWithProviders(
      <RoleQuestionHarness pair={{ ...ANCESTRY, customType: SUZERAIN, type: "custom" }} />,
    );

    await userEvent.click(nameOption(AEGON));

    expect(
      screen.getByText(
        previewReading(
          translateRole.markup("customSummary", {
            source: AEGON.name,
            strong: keepChunks,
            target: RHAENYRA.name,
            type: SUZERAIN,
          }),
        ),
        SHOWN_PREVIEW,
      ),
    ).toBeInTheDocument();
  });

  it("sums up a symmetric custom type by its typed name without a role choice", () => {
    renderWithProviders(
      <RoleQuestionHarness
        pair={{ ...SIBLINGS, customType: SWORN_SISTERS, target: ALICENT, type: "custom" }}
      />,
    );

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        previewReading(`${RHAENYS.name} і ${ALICENT.name} — «${SWORN_SISTERS}»`),
        SHOWN_PREVIEW,
      ),
    ).toBeInTheDocument();
  });

  it("wraps a long name in its answer instead of cutting it off", () => {
    renderWithProviders(<RoleQuestionHarness pair={{ ...ANCESTRY, target: DAENERYS }} />);

    const longName = screen.getByText(DAENERYS.name);
    expect(longName).toHaveClass("wrap-anywhere");
    expect(longName).not.toHaveClass("truncate");
  });

  it("chooses the other name with the arrow keys", async () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown>}");

    expect(await screen.findByRole("radio", { checked: true, name: RHAENYRA.name })).toHaveFocus();
  });

  it.each(STEP_PARENTS)(
    "words the summary of a $stepParent.gender step-parent as «$stepParentRole»",
    async ({ stepParent, stepParentRole }) => {
      renderWithProviders(
        <RoleQuestionHarness pair={{ ...ANCESTRY, source: stepParent, type: "step_parent_of" }} />,
      );

      await userEvent.click(kinOption(`${stepParent.name} — ${stepParentRole}`));

      expect(
        screen.getByText(
          previewReading(
            translateRole.markup("kinSummary", {
              role: stepParentRole,
              source: stepParent.name,
              strong: keepChunks,
              target: RHAENYRA.name,
            }),
          ),
          SHOWN_PREVIEW,
        ),
      ).toBeInTheDocument();
    },
  );

  it.each(STEP_PARENTS)(
    "names a $stepParent.gender step-parent answer «— $stepParentRole» and describes the other side as the step-daughter",
    ({ stepParent, stepParentRole }) => {
      renderWithProviders(
        <RoleQuestionHarness pair={{ ...ANCESTRY, source: stepParent, type: "step_parent_of" }} />,
      );

      expect(kinOption(`${stepParent.name} — ${stepParentRole}`)).toHaveAccessibleDescription(
        `${RHAENYRA.name} — падчерка`,
      );
    },
  );

  it.each(STEP_PARENTS)(
    "describes $stepParent.name as «— $stepChild» once Rhaenyra is the step-mother",
    ({ stepChild, stepParent }) => {
      renderWithProviders(
        <RoleQuestionHarness pair={{ ...ANCESTRY, source: stepParent, type: "step_parent_of" }} />,
      );

      expect(kinOption(`${RHAENYRA.name} — мачуха`)).toHaveAccessibleDescription(
        `${stepParent.name} — ${stepChild}`,
      );
    },
  );

  it.each(KIN_TYPES)("asks «Хто кому ким доводиться?» for a %s pair", (type) => {
    renderWithProviders(<RoleQuestionHarness pair={{ ...PARENTHOOD, type }} />);

    expect(screen.getByRole("radiogroup", { name: roleCopy.kinQuestion })).toBeInTheDocument();
  });

  it.each(PARENTHOOD_ANSWERS)(
    "offers «$name» described as «$description» for a mother and her son",
    ({ description, name }) => {
      renderWithProviders(<RoleQuestionHarness pair={PARENTHOOD} />);

      expect(kinOption(name)).toHaveAccessibleDescription(description);
    },
  );

  it.each(PARENTHOOD_ANSWERS)(
    "sums up «$summary» once «$name» is chosen",
    async ({ name, summary }) => {
      renderWithProviders(<RoleQuestionHarness pair={PARENTHOOD} />);
      expect(screen.queryByText(previewReading(summary), SHOWN_PREVIEW)).not.toBeInTheDocument();

      await userEvent.click(kinOption(name));

      expect(screen.getByText(previewReading(summary), SHOWN_PREVIEW)).toBeInTheDocument();
    },
  );

  it("keeps the guardian question and the bare names without a description, since a guardian is not kin", () => {
    renderWithProviders(<RoleQuestionHarness pair={{ ...ANCESTRY, type: "guardian_of" }} />);

    const answers = within(
      screen.getByRole("radiogroup", { name: roleCopy.types.guardian_of.question }),
    );
    expect(answers.getByRole("radio", { name: AEGON.name })).not.toHaveAccessibleDescription();
    expect(answers.getByRole("radio", { name: RHAENYRA.name })).not.toHaveAccessibleDescription();
  });

  it("announces a symmetric pair first character first, without a role choice or a visible preview", () => {
    renderWithProviders(<RoleQuestionHarness pair={SIBLINGS} />);

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(
      screen.queryByText(previewReading(SIBLINGS_SUMMARY), SHOWN_PREVIEW),
    ).not.toBeInTheDocument();
    expect(screen.getByText(SIBLINGS_SUMMARY)).toHaveAttribute("aria-live", "polite");
  });

  it("shows no missing role error and no invalid mark without an error id", () => {
    renderWithProviders(<RoleQuestionHarness pair={ANCESTRY} />);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: roleCopy.types.ancestor_of.question }),
    ).not.toHaveAttribute("aria-invalid");
  });

  it("shows the missing role error as an alert with the error id it is given", () => {
    renderWithProviders(<RoleQuestionHarness errorId={ROLE_ERROR_ID} pair={ANCESTRY} />);

    const error = screen.getByRole("alert");
    expect(error).toHaveTextContent(roleCopy.required);
    expect(error).toHaveAttribute("id", ROLE_ERROR_ID);
  });

  it("marks the question required and invalid and describes it by the missing role error", () => {
    renderWithProviders(<RoleQuestionHarness errorId={ROLE_ERROR_ID} pair={ANCESTRY} />);

    const question = screen.getByRole("radiogroup", {
      name: roleCopy.types.ancestor_of.question,
    });
    expect(question).toHaveAttribute("aria-describedby", expect.stringContaining(ROLE_ERROR_ID));
    expect(question).toHaveAccessibleDescription(roleCopy.required);
    expect(question).toHaveAttribute("aria-invalid", "true");
    expect(question).toHaveAttribute("aria-required", "true");
  });
});
