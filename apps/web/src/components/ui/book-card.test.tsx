import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, within } from "@/test-utils";

import { BookCard } from "./book-card";

const AUTHORS = ["Ursula K. Le Guin"];

const TITLE = "The Tombs of Atuan";

const LONG_TITLE = "The Counterrevolutionaries";

const SEED = "11111111-1111-4111-8111-111111111111";

const COVER = { alt: "Cover of The Tombs of Atuan", src: "https://covers.test/atuan.jpg" };

describe("BookCard cover", () => {
  it("names the fallback art after the title when the book has no cover", () => {
    renderWithProviders(<BookCard authors={AUTHORS} coverSeed={SEED} title={TITLE} />);

    expect(screen.getByRole("img", { name: TITLE })).toHaveAttribute(
      "src",
      expect.stringContaining("cover-2.png"),
    );
  });

  it("shows the real cover instead of the fallback art when the book has one", () => {
    renderWithProviders(
      <BookCard authors={AUTHORS} cover={COVER} coverSeed={SEED} title={TITLE} />,
    );

    expect(screen.getByRole("img", { name: COVER.alt })).toHaveAttribute("src", COVER.src);
    expect(screen.queryByRole("img", { name: TITLE })).not.toBeInTheDocument();
  });
});

describe("BookCard title", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hyphenates only the word wider than the card and keeps the title readable as a link", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: text.length * 10 }),
    } as unknown as CanvasRenderingContext2D);

    renderWithProviders(
      <BookCard authors={AUTHORS} coverSeed={SEED} href="/books/1" title={LONG_TITLE} />,
    );

    const link = screen.getByRole("link", { name: LONG_TITLE });
    expect(within(link).getByText("Counterrevolutionaries")).toHaveClass("hyphens-auto");
    expect(link).toHaveTextContent(LONG_TITLE);
  });

  it("leaves a title untouched when every word fits", () => {
    renderWithProviders(<BookCard authors={AUTHORS} coverSeed={SEED} title={TITLE} />);

    const heading = screen.getByRole("heading", { name: TITLE });
    expect(within(heading).getByText(TITLE)).not.toHaveClass("hyphens-auto");
  });
});
