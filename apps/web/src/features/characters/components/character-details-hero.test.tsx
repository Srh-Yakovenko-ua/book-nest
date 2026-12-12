import type { CharacterDetailsView, MediaView } from "@app/shared";
import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { makeBookCharacterView, makeCharacterDetails } from "../model/characters.fixtures";
import { CharacterDetailsHero } from "./character-details-hero";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const PLACEHOLDER_ART = "character-portrait-placeholder.png";

const portrait: MediaView = {
  contentType: "image/png",
  createdAt: "2026-06-27T00:00:00.000Z",
  height: 512,
  id: "media-portrait-1",
  kind: "avatar",
  name: "portrait.png",
  sizeBytes: 2048,
  urls: { card: "portrait-card.webp", full: "portrait-full.webp", thumb: "portrait-thumb.webp" },
  width: 512,
};

function showHero(character: CharacterDetailsView) {
  renderWithProviders(
    <CharacterDetailsHero character={character} editHref="/characters/char-1/edit" stats={null} />,
  );
}

describe("CharacterDetailsHero portrait", () => {
  it("shows the placeholder art for a character without a portrait", () => {
    showHero(makeCharacterDetails({ avatar: null, name: "цірі" }));

    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(PLACEHOLDER_ART),
    );
  });

  it("puts the upper-cased first letter of the name on the placeholder", () => {
    showHero(makeCharacterDetails({ avatar: null, name: "цірі" }));

    expect(screen.getByText("Ц")).toBeVisible();
  });

  it("shows the portrait named after the character instead of the placeholder", () => {
    showHero(makeCharacterDetails({ avatar: portrait, name: "Ґеральт" }));

    const portraitImage = screen.getByRole("img", { name: "Ґеральт" });
    expect(portraitImage).toHaveAttribute("src", portrait.urls.card);
    expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
  });
});

describe("CharacterDetailsHero global profile", () => {
  it("names no book of the character", () => {
    showHero(
      makeCharacterDetails({
        appearances: [
          makeBookCharacterView({
            appearanceNotes: "Під час бенкету в Цінтрі.",
            book: { cover: null, id: "book-1", series: null, title: "Останнє бажання" },
          }),
        ],
      }),
    );

    expect(screen.getByRole("heading", { level: 1, name: "Ґеральт" })).toBeInTheDocument();
    expect(screen.queryByText("Останнє бажання")).not.toBeInTheDocument();
    expect(screen.queryByText("Під час бенкету в Цінтрі.")).not.toBeInTheDocument();
  });

  it("shows the general description of the character", () => {
    showHero(makeCharacterDetails({ neutralDescription: "Відьмак зі школи Вовка." }));

    expect(screen.getByText("Відьмак зі школи Вовка.")).toBeInTheDocument();
  });

  it("links to the general profile edit", async () => {
    showHero(makeCharacterDetails());

    await userEvent.click(screen.getByRole("button", { name: /^Дії/u }));

    expect(await screen.findByRole("link", { name: /Редагувати/u })).toHaveAttribute(
      "href",
      "/characters/char-1/edit",
    );
  });
});
