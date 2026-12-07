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

const SHOWN_TEXT = { ignore: "[aria-live]" } as const;

const SUZERAIN = "Сюзерен";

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
    summary: translateRole("types.ancestor_of.summary", {
      source: AEGON.name,
      target: RHAENYRA.name,
    }),
  },
  {
    chosen: RHAENYRA,
    summary: translateRole("types.ancestor_of.summary", {
      source: RHAENYRA.name,
      target: AEGON.name,
    }),
  },
];

const STEP_PARENTS = [
  { catalogGender: "female", stepParent: ALICENT },
  { catalogGender: "male", stepParent: DAEMON },
  { catalogGender: "other", stepParent: VISENYA },
] as const;

function nameOption(participant: RelationshipParticipant): HTMLElement {
  return screen.getByRole("radio", { name: participant.name });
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
      expect(screen.queryByText(summary)).not.toBeInTheDocument();

      await userEvent.click(nameOption(chosen));

      expect(screen.getByText(summary, SHOWN_TEXT)).toBeInTheDocument();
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
        translateRole("customSummary", {
          source: AEGON.name,
          target: RHAENYRA.name,
          type: SUZERAIN,
        }),
        SHOWN_TEXT,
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
    "words the summary of a $stepParent.gender step-parent in the $catalogGender form",
    async ({ catalogGender, stepParent }) => {
      renderWithProviders(
        <RoleQuestionHarness pair={{ ...ANCESTRY, source: stepParent, type: "step_parent_of" }} />,
      );

      await userEvent.click(nameOption(stepParent));

      expect(
        screen.getByText(
          translateRole("types.step_parent_of.summary", {
            gender: catalogGender,
            source: stepParent.name,
            target: RHAENYRA.name,
          }),
          SHOWN_TEXT,
        ),
      ).toBeInTheDocument();
    },
  );

  it("sums up a symmetric pair first character first, without a role choice", () => {
    renderWithProviders(<RoleQuestionHarness pair={SIBLINGS} />);

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.getByText(SIBLINGS_SUMMARY, SHOWN_TEXT)).toBeInTheDocument();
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
