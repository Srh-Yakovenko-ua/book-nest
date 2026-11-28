import { afterEach, describe, expect, it } from "vitest";

import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { RelationshipParticipant } from "../model/relationship-form-schema";

import { RelationshipFocusParticipant } from "./relationship-focus-participant";

type BoxMetrics = Record<(typeof BOX_METRICS)[number], number>;

const BOX_METRICS = ["clientHeight", "clientWidth", "scrollHeight", "scrollWidth"] as const;

const LINE_BOX = {
  clamped: { clientHeight: 20, clientWidth: 120, scrollHeight: 20, scrollWidth: 400 },
  fitting: { clientHeight: 20, clientWidth: 200, scrollHeight: 20, scrollWidth: 200 },
} as const satisfies Record<string, BoxMetrics>;

const CONQUEROR = {
  line: "Aegon I Targaryen",
  participant: {
    avatarUrl: null,
    id: "a0a0a0a0-0000-4000-8000-000000000001",
    name: "Aegon I Targaryen (the Conqueror)",
  } satisfies RelationshipParticipant,
} as const;

let restoreMetrics: () => void = () => undefined;

function stubLineBox(metrics: BoxMetrics) {
  const originals = BOX_METRICS.map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  );

  for (const name of BOX_METRICS) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => metrics[name],
    });
  }

  restoreMetrics = () => {
    for (const [name, descriptor] of originals) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
        continue;
      }
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    }
  };
}

afterEach(() => {
  restoreMetrics();
  restoreMetrics = () => undefined;
});

describe("RelationshipFocusParticipant", () => {
  it("reveals the full qualified name on hover once a line of it is cut short", async () => {
    stubLineBox(LINE_BOX.clamped);
    renderWithProviders(
      <RelationshipFocusParticipant id="relationship-source" participant={CONQUEROR.participant} />,
    );

    await userEvent.hover(screen.getByText(CONQUEROR.line));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(CONQUEROR.participant.name);
  });

  it("offers no tooltip on hover while the whole name fits", async () => {
    stubLineBox(LINE_BOX.fitting);
    renderWithProviders(
      <RelationshipFocusParticipant id="relationship-source" participant={CONQUEROR.participant} />,
    );

    await userEvent.hover(screen.getByText(CONQUEROR.line));

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
