import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen } from "@/test-utils";

import { HyphenatedName } from "./hyphenated-name";

const CHARACTER_WIDTH = 10;

function stubTextLayout(containerWidth: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(containerWidth);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: (text: string) => ({ width: text.length * CHARACTER_WIDTH }),
  } as unknown as CanvasRenderingContext2D);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("HyphenatedName", () => {
  it("keeps the name untouched when every word fits", () => {
    stubTextLayout(120);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Дев’ятий Дім" />
      </h3>,
    );

    expect(screen.getByText("Дев’ятий Дім")).toBeInTheDocument();
  });

  it("lets only the word wider than its container be hyphenated", () => {
    stubTextLayout(60);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Дев’ятий Дім" />
      </h3>,
    );

    expect(screen.getByRole("heading", { name: "Дев’ятий Дім" })).toBeInTheDocument();
    const oversized = screen.getByText("Дев’ятий");
    expect(oversized).toHaveClass("hyphens-auto");
    expect(oversized).toHaveAttribute("lang", "uk");
  });

  it("counts negative letter spacing before calling a word too wide", () => {
    stubTextLayout(75);
    renderWithProviders(
      <h3 style={{ letterSpacing: "-1px" }}>
        <HyphenatedName text="Дев’ятий Дім" />
      </h3>,
    );

    expect(screen.getByText("Дев’ятий Дім")).toBeInTheDocument();
  });

  it("hyphenates a Latin word by English rules", () => {
    stubTextLayout(60);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Дім Kingdoms" />
      </h3>,
    );

    expect(screen.getByText("Kingdoms")).toHaveAttribute("lang", "en");
  });
});
