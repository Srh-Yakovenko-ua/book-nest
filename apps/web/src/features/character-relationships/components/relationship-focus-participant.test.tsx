import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipFocusParticipant } from "./relationship-focus-participant";

const participants = messages.relationships.editor.participants;

const CONQUEROR = {
  line: "Aegon I Targaryen",
  participant: {
    avatarUrl: null,
    id: "a0a0a0a0-0000-4000-8000-000000000001",
    name: "Aegon I Targaryen (the Conqueror)",
  } satisfies RelationshipParticipant,
  qualifier: "the Conqueror",
} as const;

describe("RelationshipFocusParticipant", () => {
  it("wraps the name and its qualifier instead of cutting either line short", () => {
    renderWithProviders(
      <RelationshipFocusParticipant id="relationship-source" participant={CONQUEROR.participant} />,
    );

    expect(screen.getByText(CONQUEROR.line)).not.toHaveClass("truncate");
    expect(screen.getByText(CONQUEROR.qualifier)).not.toHaveClass("truncate");
  });

  it("shows the focus label and keeps the whole qualified name as screen reader text", () => {
    renderWithProviders(
      <RelationshipFocusParticipant id="relationship-source" participant={CONQUEROR.participant} />,
    );

    expect(screen.getByText(participants.focus)).toBeInTheDocument();
    expect(screen.getByText(CONQUEROR.participant.name)).toBeInTheDocument();
  });
});
