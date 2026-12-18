import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import { makeDedicationBook } from "../model/dedications.fixtures";
import { DedicationModal } from "./dedication-modal";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copyLabel = messages.dedications.modal.copy;

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/genres")) {
      return Promise.resolve(
        new Response(JSON.stringify([]), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DedicationModal copy action", () => {
  it("offers to copy a dedication that has text", async () => {
    renderWithProviders(
      <DedicationModal
        book={makeDedicationBook({ dedication: "Моїй мамі, яка навчила мене мріяти." })}
        onFavoriteChanged={vi.fn()}
        onOpenChange={vi.fn()}
        open
      />,
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: copyLabel })).toBeInTheDocument();
  });

  it.each([
    { dedication: null, kind: "no dedication" },
    { dedication: "   ", kind: "a blank dedication" },
  ])("offers no copy action for a book with $kind", async ({ dedication }) => {
    renderWithProviders(
      <DedicationModal
        book={makeDedicationBook({ dedication })}
        onFavoriteChanged={vi.fn()}
        onOpenChange={vi.fn()}
        open
      />,
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: copyLabel })).not.toBeInTheDocument();
  });
});
