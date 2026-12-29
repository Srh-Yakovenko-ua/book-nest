const SYLLABLES = {
  cyrillic: /\p{Script=Cyrillic}/u,
  digit: /\p{Nd}/u,
  inseparableOnsets: ["дз", "дж", "ch", "ph", "sh", "th", "wh"],
  letter: /[\p{L}\p{M}]/u,
  minimumHeadLetters: 2,
  minimumTailLetters: { cyrillic: 2, latin: 3 },
  precedingSigns: /['’ʼьъ]/u,
  silentLatinEnding: /e[ds]?(?=\P{L}*$)/u,
  softenedVowel: "ьо",
  vowels: { cyrillic: /[аеєиіїоуюяёыэ]/u, latin: /[aeiouyàáâäæèéêëìíîïòóôöøœùúûü]/u },
} as const;

const SOFT_HYPHEN = "\u00AD";

export function joinWithSoftHyphens(syllables: readonly string[]): string {
  return syllables.join(SOFT_HYPHEN);
}

export function splitSyllables(word: string): readonly string[] {
  if (SYLLABLES.digit.test(word)) return [word];

  const letters = [...word];
  const lowered = letters.map((letter) => letter.toLowerCase());
  const script = SYLLABLES.cyrillic.test(word) ? "cyrillic" : "latin";
  const vowels = vowelPositions({ letters: lowered, script });

  const breaks = vowels
    .slice(1)
    .flatMap((vowel, index) => {
      const previousVowel = vowels[index];
      if (previousVowel === undefined) return [];
      if (vowel - previousVowel === 1) return script === "cyrillic" ? [vowel] : [];
      return [onsetStart({ letters: lowered, previousVowel, vowel })];
    })
    .reduce<readonly number[]>((accepted, position) => {
      const head = letters.slice(accepted.at(-1) ?? 0, position);
      const tail = letters.slice(position);
      const isAllowed =
        countLetters(head) >= SYLLABLES.minimumHeadLetters &&
        countLetters(tail) >= SYLLABLES.minimumTailLetters[script];
      return isAllowed ? [...accepted, position] : accepted;
    }, []);

  return [0, ...breaks].map((start, index) => letters.slice(start, breaks[index]).join(""));
}

function countLetters(letters: readonly string[]): number {
  return letters.filter((letter) => SYLLABLES.letter.test(letter)).length;
}

function onsetStart({
  letters,
  previousVowel,
  vowel,
}: {
  letters: readonly string[];
  previousVowel: number;
  vowel: number;
}): number {
  const lastConsonant = vowel - 1;
  if (letters.slice(lastConsonant, vowel + 1).join("") === SYLLABLES.softenedVowel) {
    return Math.max(lastConsonant - 1, previousVowel + 1);
  }
  if (SYLLABLES.precedingSigns.test(letters[lastConsonant] ?? "")) return vowel;

  const onsetPair = letters.slice(lastConsonant - 1, vowel).join("");
  const hasInseparableOnset = SYLLABLES.inseparableOnsets.some((onset) => onset === onsetPair);
  return hasInseparableOnset && lastConsonant - 1 > previousVowel
    ? lastConsonant - 1
    : lastConsonant;
}

function vowelPositions({
  letters,
  script,
}: {
  letters: readonly string[];
  script: keyof typeof SYLLABLES.vowels;
}): readonly number[] {
  const silentPosition =
    script === "latin" ? letters.join("").search(SYLLABLES.silentLatinEnding) : -1;

  return letters.flatMap((letter, position) => {
    if (position === silentPosition || !SYLLABLES.vowels[script].test(letter)) return [];
    const next = letters[position + 1] ?? "";
    const opensNextSyllable = letter === "y" && SYLLABLES.vowels.latin.test(next);
    const followsQ = letter === "u" && letters[position - 1] === "q";
    return opensNextSyllable || followsQ ? [] : [position];
  });
}
