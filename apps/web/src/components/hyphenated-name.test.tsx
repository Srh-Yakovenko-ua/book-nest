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

    expect(screen.getByText("Дев’\u00ADятий Дім")).toBeInTheDocument();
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

  it("splits a capitalized Latin word between its syllables", () => {
    stubTextLayout(60);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Дім Kingdoms" />
      </h3>,
    );

    expect(screen.getByText("Дім King\u00ADdoms")).toBeInTheDocument();
  });

  it("splits a word next to a middle dot and keeps the rest of the name", () => {
    stubTextLayout(50);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Відьмак · тест" />
      </h3>,
    );

    expect(screen.getByText("Відь\u00ADмак · тест")).toBeInTheDocument();
  });

  it("keeps the accessible name free of invisible hyphens", () => {
    stubTextLayout(50);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Відьмак · тест" />
      </h3>,
    );

    expect(screen.getByRole("heading")).toHaveAccessibleName("Відьмак · тест");
  });

  it("leaves every word whole when a syllable with a hyphen does not fit", () => {
    stubTextLayout(40);
    renderWithProviders(
      <h3>
        <HyphenatedName text="Відьмак · тестова" />
      </h3>,
    );

    expect(screen.getByText("Відьмак · тестова")).toBeInTheDocument();
  });

  it("leaves the name whole in a column below the minimum width", () => {
    stubTextLayout(50);
    renderWithProviders(
      <h3>
        <HyphenatedName minColumnPx={51} text="Відьмак · тест" />
      </h3>,
    );

    expect(screen.getByText("Відьмак · тест")).toBeInTheDocument();
  });

  it("never splits a number", () => {
    stubTextLayout(50);
    renderWithProviders(
      <h3>
        <HyphenatedName text="1234567890" />
      </h3>,
    );

    expect(screen.getByText("1234567890")).toBeInTheDocument();
  });
});
