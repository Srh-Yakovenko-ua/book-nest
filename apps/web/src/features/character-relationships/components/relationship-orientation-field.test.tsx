import type { RelationshipDirectionality, RelationshipType } from "@app/shared";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { CreateOrientation } from "../model/relationship-create-semantics";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { toEffectiveCreateEndpoints } from "../model/relationship-create-semantics";
import { RelationshipOrientationField } from "./relationship-orientation-field";

const orientationCopy = messages.relationships.editor.orientation;

const translateOrientation = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.orientation",
});

const translatePreview = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.preview",
});

const DISTRUST_ROLE = messages.relationships.types.distrusts.toLocaleLowerCase("uk");

const AEMMA: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "aemma-arryn",
  name: "Aemma Arryn",
};

const RHAENYRA: RelationshipParticipant = {
  avatarUrl: null,
  gender: "female",
  id: "rhaenyra-targaryen",
  name: "Rhaenyra Targaryen",
};

const BAELON: RelationshipParticipant = {
  avatarUrl: null,
  gender: "male",
  id: "baelon-targaryen",
  name: "Baelon Targaryen",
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

const STEP_OPTION = {
  alicentStepMother: optionName("Rhaenyra Targaryen — падчерка", "Alicent Hightower — мачуха"),
  rhaenyraStepMother: optionName("Rhaenyra Targaryen — мачуха", "Alicent Hightower — падчерка"),
};

function optionName(first: string, second: string): string {
  return translateOrientation("rolesOption", { first, second });
}

function OrientationHarness({
  customType = "",
  directionality = "directed",
  initialOrientation = "forward",
  onOrientationChange,
  participantA = AEMMA,
  participantB = RHAENYRA,
  type = "biological_parent_of",
}: {
  customType?: string;
  directionality?: RelationshipDirectionality;
  initialOrientation?: CreateOrientation;
  onOrientationChange?: (orientation: CreateOrientation) => void;
  participantA?: RelationshipParticipant;
  participantB?: RelationshipParticipant;
  type?: RelationshipType;
}) {
  const [orientation, setOrientation] = useState<CreateOrientation>(initialOrientation);
  return (
    <RelationshipOrientationField
      customType={customType}
      directionality={directionality}
      onOrientationChange={(next) => {
        setOrientation(next);
        onOrientationChange?.(next);
      }}
      orientation={orientation}
      participantA={participantA}
      participantB={participantB}
      type={type}
    />
  );
}

function savedStepParent(orientation: CreateOrientation): string {
  return toEffectiveCreateEndpoints({
    directionality: "directed",
    orientation,
    participantA: RHAENYRA,
    participantB: ALICENT,
  }).source.name;
}

function sentenceName(source: string, target: string): string {
  return translatePreview("directed", { source, target, type: DISTRUST_ROLE });
}

describe("RelationshipOrientationField", () => {
  it("names each role assignment by both characters, first character first, with their lowercased kin roles", () => {
    renderWithProviders(<OrientationHarness />);

    expect(
      screen.getByRole("radio", {
        name: optionName("Aemma Arryn — мати", "Rhaenyra Targaryen — донька"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", {
        name: optionName("Aemma Arryn — донька", "Rhaenyra Targaryen — мати"),
      }),
    ).toBeInTheDocument();
  });

  it("checks the other role assignment once it is selected", async () => {
    renderWithProviders(<OrientationHarness />);
    const forward = screen.getByRole("radio", {
      name: optionName("Aemma Arryn — мати", "Rhaenyra Targaryen — донька"),
    });
    const reverse = screen.getByRole("radio", {
      name: optionName("Aemma Arryn — донька", "Rhaenyra Targaryen — мати"),
    });

    await userEvent.click(reverse);

    expect(reverse).toBeChecked();
    expect(forward).not.toBeChecked();
  });

  it("names a male target of a parent type as son", () => {
    renderWithProviders(<OrientationHarness participantB={BAELON} />);

    expect(
      screen.getByRole("radio", {
        name: optionName("Aemma Arryn — мати", "Baelon Targaryen — син"),
      }),
    ).toBeInTheDocument();
  });

  it("keeps a custom type name as typed and names the target without a role", () => {
    renderWithProviders(<OrientationHarness customType="Сюзерен" type="custom" />);

    expect(
      screen.getByRole("radio", {
        name: optionName("Aemma Arryn — Сюзерен", "Rhaenyra Targaryen"),
      }),
    ).toBeInTheDocument();
  });

  it("offers a type without an inverse as a full sentence under the direction legend", () => {
    renderWithProviders(<OrientationHarness type="distrusts" />);

    const direction = within(
      screen.getByRole("radiogroup", {
        description: orientationCopy.hint,
        name: orientationCopy.legend,
      }),
    );
    expect(
      direction.getByRole("radio", { name: sentenceName("Aemma Arryn", "Rhaenyra Targaryen") }),
    ).toBeInTheDocument();
  });

  it("offers the sentence of a type without an inverse with the names swapped as the other option", () => {
    renderWithProviders(<OrientationHarness type="distrusts" />);

    expect(
      screen.getByRole("radio", { name: sentenceName("Rhaenyra Targaryen", "Aemma Arryn") }),
    ).toBeInTheDocument();
  });

  it("offers both role assignments of a step pair under the roles legend, one radio each", () => {
    renderWithProviders(
      <OrientationHarness participantA={RHAENYRA} participantB={ALICENT} type="step_parent_of" />,
    );

    const roles = within(
      screen.getByRole("radiogroup", {
        description: orientationCopy.rolesHint,
        name: orientationCopy.rolesLegend,
      }),
    );
    expect(roles.getAllByRole("radio")).toHaveLength(2);
    expect(roles.getByRole("radio", { name: STEP_OPTION.rhaenyraStepMother })).toBeInTheDocument();
    expect(roles.getByRole("radio", { name: STEP_OPTION.alicentStepMother })).toBeInTheDocument();
  });

  it.each([
    {
      initialOrientation: "reverse",
      option: STEP_OPTION.rhaenyraStepMother,
      stepMother: RHAENYRA.name,
    },
    {
      initialOrientation: "forward",
      option: STEP_OPTION.alicentStepMother,
      stepMother: ALICENT.name,
    },
  ] as const)(
    "saves $stepMother as the step-parent once the option naming her мачуха is chosen",
    async ({ initialOrientation, option, stepMother }) => {
      const onOrientationChange = vi.fn<(orientation: CreateOrientation) => void>();
      renderWithProviders(
        <OrientationHarness
          initialOrientation={initialOrientation}
          onOrientationChange={onOrientationChange}
          participantA={RHAENYRA}
          participantB={ALICENT}
          type="step_parent_of"
        />,
      );

      await userEvent.click(screen.getByRole("radio", { name: option }));

      expect(
        onOrientationChange.mock.calls.map(([orientation]) => savedStepParent(orientation)),
      ).toEqual([stepMother]);
    },
  );

  it("moves to the other role assignment with the arrow keys", async () => {
    renderWithProviders(
      <OrientationHarness participantA={RHAENYRA} participantB={ALICENT} type="step_parent_of" />,
    );

    await userEvent.tab();
    expect(screen.getByRole("radio", { name: STEP_OPTION.rhaenyraStepMother })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown>}");

    expect(
      await screen.findByRole("radio", { checked: true, name: STEP_OPTION.alicentStepMother }),
    ).toHaveFocus();
  });

  it("names the roles of a character of unknown gender in neutral words", () => {
    renderWithProviders(
      <OrientationHarness participantA={RHAENYRA} participantB={VISENYA} type="step_parent_of" />,
    );

    expect(
      screen.getByRole("radio", {
        name: optionName("Rhaenyra Targaryen — мачуха", "Visenya Targaryen — пасинок чи падчерка"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", {
        name: optionName("Rhaenyra Targaryen — падчерка", "Visenya Targaryen — вітчим чи мачуха"),
      }),
    ).toBeInTheDocument();
  });

  it("states the roles of a symmetric type once, under the roles legend, without a choice", () => {
    renderWithProviders(
      <OrientationHarness
        directionality="symmetric"
        participantA={RHAENYRA}
        participantB={DAEMON}
        type="spouse_of"
      />,
    );

    const roles = screen.getByRole("group", { name: orientationCopy.rolesLegend });
    expect(roles).toHaveTextContent("Rhaenyra Targaryen — дружина");
    expect(roles).toHaveTextContent("Daemon Targaryen — чоловік");
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});
