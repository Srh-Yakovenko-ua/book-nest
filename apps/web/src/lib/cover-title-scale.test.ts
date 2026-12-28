import { describe, expect, it } from "vitest";

import { coverTitleScale, coverWordParts } from "./cover-title-scale";

describe("coverTitleScale", () => {
  it.each([
    "Дюна",
    "Гаррі Поттер і смертельні реліквії",
    "A Wizard of Earthsea",
    "Сто років самотності та ще одна дуже довга назва з короткими словами",
    "",
  ])("keeps the usual size when every word fits: %s", (title) => {
    expect(coverTitleScale(title)).toBe(1);
  });

  it("shrinks a title whose longest word is wider than the cover", () => {
    expect(coverTitleScale("Нескінченноперехоплюваний")).toBeLessThan(0.6);
  });

  it("shrinks a title by its longest word, whatever the other words are", () => {
    const longWord = "Counterrevolutionaries";

    expect(coverTitleScale(`The ${longWord} of Oz`)).toBe(coverTitleScale(longWord));
  });

  it("keeps the usual size when a compound fits in parts", () => {
    expect(coverTitleScale("Науково-фантастичний збірник")).toBe(1);
  });

  it("shrinks a compound by its widest part when that part does not fit", () => {
    expect(coverTitleScale("Псевдо-нескінченноперехоплюваний")).toBe(
      coverTitleScale("нескінченноперехоплюваний"),
    );
  });

  it("does not count combining marks as letters", () => {
    const word = "Найвідповідальніший";

    expect(coverTitleScale(word.normalize("NFD"))).toBe(coverTitleScale(word));
  });
});

describe("coverWordParts", () => {
  it("keeps a compound whole when it fits on one line", () => {
    expect(coverWordParts("Spider-Man", 1)).toEqual(["Spider-Man"]);
  });

  it("splits a compound after its own hyphen when it does not fit", () => {
    expect(coverWordParts("Науково-фантастичний", 1)).toEqual(["Науково-", "фантастичний"]);
  });

  it("keeps a compound whole when the reduced title size makes it fit", () => {
    expect(coverWordParts("Науково-фантастичний", 0.5)).toEqual(["Науково-фантастичний"]);
  });

  it("never splits a word without its own hyphen", () => {
    expect(coverWordParts("Counterrevolutionaries", 1)).toEqual(["Counterrevolutionaries"]);
  });
});
