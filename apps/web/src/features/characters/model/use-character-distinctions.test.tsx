import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import { makeCharacterSummary } from "./characters.fixtures";
import { useCharacterDistinctions } from "./use-character-distinctions";

const ROLE = { customRole: null, id: "role-1", isSpoiler: false, position: 0 } as const;

function distinctionsOf(items: Parameters<ReturnType<typeof useCharacterDistinctions>>[0]) {
  const { result } = renderHook(() => useCharacterDistinctions(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider locale="uk" messages={messages} timeZone="UTC">
        {children}
      </NextIntlClientProvider>
    ),
  });
  return Object.fromEntries(result.current(items));
}

describe("useCharacterDistinctions", () => {
  it("adds nothing to a name nobody shares", () => {
    expect(distinctionsOf([makeCharacterSummary()])).toEqual({});
  });

  it("tells namesakes apart by their visible role", () => {
    expect(
      distinctionsOf([
        makeCharacterSummary({
          characterId: "a",
          name: "Джон",
          roles: [{ ...ROLE, roleType: "antagonist" }],
        }),
        makeCharacterSummary({
          characterId: "b",
          name: "джон",
          roles: [{ ...ROLE, customRole: "Коваль", roleType: "custom" }],
        }),
      ]),
    ).toEqual({ a: "Антагоніст", b: "Коваль" });
  });

  it("says so when nothing visible differs and never names a spoiler role", () => {
    expect(
      distinctionsOf([
        makeCharacterSummary({ characterId: "a", name: "Джон" }),
        makeCharacterSummary({
          characterId: "b",
          name: "Джон",
          roles: [{ ...ROLE, isSpoiler: true, roleType: "antagonist" }],
        }),
      ]),
    ).toEqual({ a: messages.common.indistinguishable, b: messages.common.indistinguishable });
  });
});
