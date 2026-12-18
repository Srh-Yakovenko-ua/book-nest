import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { makeDedicationBook } from "../model/dedications.fixtures";
import { DedicationRow } from "./dedication-row";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copyLabel = messages.dedications.card.copy;

describe("DedicationRow copy action", () => {
  it("offers to copy a dedication that has text", () => {
    renderWithProviders(
      <DedicationRow
        book={makeDedicationBook({ dedication: "Моїй мамі, яка навчила мене мріяти." })}
        onOpen={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: copyLabel })).toBeInTheDocument();
  });

  it.each([
    { dedication: null, kind: "no dedication" },
    { dedication: "   ", kind: "a blank dedication" },
  ])("offers no copy action for a book with $kind", ({ dedication }) => {
    renderWithProviders(
      <DedicationRow book={makeDedicationBook({ dedication })} onOpen={vi.fn()} />,
    );

    expect(screen.queryByRole("button", { name: copyLabel })).not.toBeInTheDocument();
  });
});
