import "@testing-library/jest-dom/vitest";
import type { BookCharacterView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { characterImpressionPreviewsOf } from "../model/character-impression-previews";
import { makeBookCharacterView, makeCharacterAppearanceBook } from "../model/characters.fixtures";
import { CharacterImpressionPreviews } from "./character-impression-previews";

const overview = messages.characters.page.hub.impressions.overview;

function appearanceIn(
  id: string,
  title: string,
  overrides: Partial<BookCharacterView> = {},
): BookCharacterView {
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id, title }),
    bookId: id,
    id: `appearance-${id}`,
    personalImpression: `Враження про «${title}».`,
    ...overrides,
  });
}

function showPreviews(appearances: BookCharacterView[]) {
  const onOpenAll = vi.fn();
  const onOpenBook = vi.fn<(bookId: string) => void>();
  renderWithProviders(
    <CharacterImpressionPreviews
      addAction={<button type="button">Додати з тесту</button>}
      onOpenAll={onOpenAll}
      onOpenBook={onOpenBook}
      previews={characterImpressionPreviewsOf(appearances)}
    />,
  );
  return { onOpenAll, onOpenBook };
}

describe("CharacterImpressionPreviews", () => {
  it("shows at most three impressions in the order of the books", () => {
    showPreviews([
      appearanceIn("book-1", "Останнє бажання"),
      appearanceIn("book-2", "Меч призначення"),
      appearanceIn("book-3", "Кров ельфів"),
      appearanceIn("book-4", "Час презирства"),
    ]);

    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      `${overview.previewIn} Останнє бажання`,
      `${overview.previewIn} Меч призначення`,
      `${overview.previewIn} Кров ельфів`,
    ]);
  });

  it("leaves out hidden, spoiler and empty impressions", () => {
    showPreviews([
      appearanceIn("book-1", "Останнє бажання", {
        hiddenFields: ["personalImpression"],
        personalImpression: null,
      }),
      appearanceIn("book-2", "Меч призначення", { personalImpressionIsSpoiler: true }),
      appearanceIn("book-3", "Кров ельфів", { personalImpression: "   " }),
      appearanceIn("book-4", "Час презирства"),
    ]);

    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
    expect(screen.getByText("Враження про «Час презирства».")).toBeInTheDocument();
    expect(screen.queryByText("Враження про «Меч призначення».")).not.toBeInTheDocument();
  });

  it("opens the book of a preview", async () => {
    const { onOpenBook } = showPreviews([appearanceIn("book-2", "Меч призначення")]);

    await userEvent.click(
      screen.getByRole("button", { name: `${overview.previewIn} Меч призначення` }),
    );

    expect(onOpenBook).toHaveBeenCalledExactlyOnceWith("book-2");
  });

  it("opens every impression from the link under the previews", async () => {
    const { onOpenAll } = showPreviews([appearanceIn("book-1", "Останнє бажання")]);

    await userEvent.click(screen.getByRole("button", { name: overview.all }));

    expect(onOpenAll).toHaveBeenCalledTimes(1);
  });

  it("says there is nothing to show and keeps the add action", () => {
    showPreviews([
      appearanceIn("book-1", "Останнє бажання", { personalImpressionIsSpoiler: true }),
    ]);

    expect(screen.getByText(overview.empty)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: overview.all })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Додати з тесту" })).toBeInTheDocument();
  });
});
