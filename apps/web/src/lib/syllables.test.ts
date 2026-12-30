import { normalizeSearch } from "@app/shared";
import { describe, expect, it } from "vitest";

import { joinWithSoftHyphens, splitSyllables } from "./syllables";

describe("splitSyllables", () => {
  it.each([
    ["Відьмак", ["Відь", "мак"]],
    ["Безрозсудна", ["Без", "роз", "суд", "на"]],
    ["Академія", ["Ака", "де", "мія"]],
    ["Онейромантка", ["Оней", "ро", "мант", "ка"]],
    ["Дев’ятий", ["Дев’", "ятий"]],
    ["Медвідь", ["Мед", "відь"]],
    ["Ненаджений", ["Не", "на", "дже", "ний"]],
    ["Третього", ["Тре", "тьо", "го"]],
    ["Останнього", ["Ос", "тан", "ньо", "го"]],
    ["Корольов", ["Ко", "ро", "льов"]],
  ])("splits the Ukrainian word %s", (word, syllables) => {
    expect(splitSyllables(word)).toEqual(syllables);
  });

  it.each([
    ["Kingdoms", ["King", "doms"]],
    ["Vampire", ["Vam", "pire"]],
    ["Brothers", ["Bro", "thers"]],
    ["Queens", ["Queens"]],
    ["Changes", ["Changes"]],
    ["Changes,", ["Changes,"]],
    ["Cursed ", ["Cursed "]],
  ])("splits the capitalized Latin word %s", (word, syllables) => {
    expect(splitSyllables(word)).toEqual(syllables);
  });

  it.each(["2026", "К05", "2026-11-25", "123456789012"])("keeps %s whole", (word) => {
    expect(splitSyllables(word)).toEqual([word]);
  });

  it.each(["Дім", "·", "", "Ілля"])("never leaves a single letter alone in %j", (word) => {
    for (const syllable of splitSyllables(word).slice(0, -1)) {
      expect(syllable.length).toBeGreaterThan(1);
    }
    expect(splitSyllables(word).join("")).toBe(word);
  });

  it("keeps punctuation attached to the word", () => {
    expect(splitSyllables("«Відьмак»")).toEqual(["«Відь", "мак»"]);
  });
});

describe("joinWithSoftHyphens", () => {
  it("puts an invisible hyphen between the syllables", () => {
    expect(joinWithSoftHyphens(["Відь", "мак"])).toBe("Відь\u00ADмак");
  });

  it("does not break a search with a title copied from a card", () => {
    expect(normalizeSearch(joinWithSoftHyphens(["Відь", "мак"]))).toBe("Відьмак");
  });
});
