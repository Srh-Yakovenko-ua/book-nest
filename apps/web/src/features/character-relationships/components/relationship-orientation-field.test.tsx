import type { RelationshipType } from "@app/shared";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { CreateOrientation } from "../model/relationship-create-semantics";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipOrientationField } from "./relationship-orientation-field";

const translateOrientation = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.orientation",
});

const translateReverse = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.reverseTypes",
});

const DISTRUST_ROLES = {
  source: messages.relationships.types.distrusts.toLocaleLowerCase("uk"),
  target: translateReverse("distrusts").toLocaleLowerCase("uk"),
};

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

function optionName(source: string, target: string): string {
  return translateOrientation("option", { source, target });
}

function OrientationHarness({
  customType = "",
  participantB = RHAENYRA,
  type = "biological_parent_of",
}: {
  customType?: string;
  participantB?: RelationshipParticipant;
  type?: RelationshipType;
}) {
  const [orientation, setOrientation] = useState<CreateOrientation>("forward");
  return (
    <RelationshipOrientationField
      customType={customType}
      onOrientationChange={setOrientation}
      orientation={orientation}
      participantA={AEMMA}
      participantB={participantB}
      type={type}
    />
  );
}

describe("RelationshipOrientationField", () => {
  it("names each direction by both characters and their lowercased kin roles", () => {
    renderWithProviders(<OrientationHarness />);

    expect(
      screen.getByRole("radio", {
        name: optionName("Aemma Arryn — мати", "Rhaenyra Targaryen — донька"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", {
        name: optionName("Rhaenyra Targaryen — мати", "Aemma Arryn — донька"),
      }),
    ).toBeInTheDocument();
  });

  it("checks the other direction once it is selected", async () => {
    renderWithProviders(<OrientationHarness />);
    const forward = screen.getByRole("radio", {
      name: optionName("Aemma Arryn — мати", "Rhaenyra Targaryen — донька"),
    });
    const reverse = screen.getByRole("radio", {
      name: optionName("Rhaenyra Targaryen — мати", "Aemma Arryn — донька"),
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

  it("names the target of a type without an inverse by its reverse role", () => {
    renderWithProviders(<OrientationHarness type="distrusts" />);

    expect(
      screen.getByRole("radio", {
        name: optionName(
          `Aemma Arryn — ${DISTRUST_ROLES.source}`,
          `Rhaenyra Targaryen — ${DISTRUST_ROLES.target}`,
        ),
      }),
    ).toBeInTheDocument();
  });

  it("keeps the roles of a type without an inverse when the direction is reversed", () => {
    renderWithProviders(<OrientationHarness type="distrusts" />);

    expect(
      screen.getByRole("radio", {
        name: optionName(
          `Rhaenyra Targaryen — ${DISTRUST_ROLES.source}`,
          `Aemma Arryn — ${DISTRUST_ROLES.target}`,
        ),
      }),
    ).toBeInTheDocument();
  });
});
