const COVER_TITLE = {
  fitReserve: 0.98,
  fontSizeShare: 0.09,
  widthShare: 2 / 3,
} as const;

const UNKNOWN_GLYPH_WIDTH = 100;

const GLYPHS_BY_WIDTH = {
  20: "'",
  25: "’ʼ",
  26: ".",
  27: ",",
  28: ":!",
  29: "j;()/",
  31: "ilії[]łı",
  32: "t",
  34: "f",
  35: 'J"',
  36: "IІЇ",
  38: "1",
  44: "”",
  45: "“",
  46: "rsґ„",
  47: "zг",
  48: "з*",
  49: "cс?-‐‑",
  50: "vє7",
  51: "aeyаеуёэ",
  52: "5",
  53: "xх2",
  54: "Ґдь",
  55: "gk34«»",
  56: "oГвоø",
  57: "Sбтя",
  58: "bqЗ8+",
  59: "Fdpлрч69–đ",
  60: "LZhuкŁ",
  61: "YnЬ",
  62: "PРъ",
  63: "EБЕЁнп#ß",
  64: "ц0",
  65: "BTВДТий",
  66: "AVАУ",
  67: "XХ",
  68: "RЯ",
  69: "U",
  70: "CKЄСЭ",
  71: "КЛ",
  72: "GNЪ",
  73: "Чм%",
  74: "æ",
  75: "DĐ",
  78: "OQwОØ",
  79: "HНП",
  80: "Ц",
  81: "ИЙюы",
  82: "œ",
  83: "ф…",
  87: "ж",
  88: "—&@Æ",
  90: "mФшщ",
  91: "MМ",
  95: "W",
  97: "ЫŒ",
  101: "Ж№",
  105: "Ю",
  108: "ШЩ",
} as const;

const WIDTH_BY_GLYPH = new Map(
  Object.entries(GLYPHS_BY_WIDTH).flatMap(([width, glyphs]) =>
    Array.from(glyphs, (glyph) => [glyph, Number(width)] as const),
  ),
);

const COMBINING_MARKS = /\p{Mark}/gu;

const OWN_HYPHEN_BREAK = /(?<=\S[-‐–—/])(?=[^\s\-‐–—/])/u;

const AVAILABLE_WIDTH = COVER_TITLE.widthShare / COVER_TITLE.fontSizeShare;

export function coverTitleScale(title: string): number {
  const parts = title.split(/\s+/u).flatMap((word) => word.split(OWN_HYPHEN_BREAK));
  const longestPart = Math.max(0, ...parts.map(wordWidthInEm));
  if (longestPart <= AVAILABLE_WIDTH) return 1;
  return (AVAILABLE_WIDTH / longestPart) * COVER_TITLE.fitReserve;
}

export function coverWordParts(word: string, scale: number): readonly string[] {
  if (wordWidthInEm(word) * scale <= AVAILABLE_WIDTH) return [word];
  return word.split(OWN_HYPHEN_BREAK);
}

function glyphWidth(glyph: string): number {
  const baseGlyph = glyph.normalize("NFD").replace(COMBINING_MARKS, "");
  if (baseGlyph === "") return 0;
  return WIDTH_BY_GLYPH.get(glyph) ?? WIDTH_BY_GLYPH.get(baseGlyph) ?? UNKNOWN_GLYPH_WIDTH;
}

function wordWidthInEm(word: string): number {
  const glyphs = Array.from(word.normalize("NFC"));
  return glyphs.reduce((width, glyph) => width + glyphWidth(glyph), 0) / 100;
}
