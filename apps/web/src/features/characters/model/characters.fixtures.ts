import type {
  BookCharacterRosterItem,
  BookCharacterSummaryView,
  BookCharacterUnlinkPreview,
  BookCharacterView,
  CharacterAppearanceBook,
  CharacterBookExploreSummaryView,
  CharacterCatalogItemView,
  CharacterDeletionPreview,
  CharacterDeletionResult,
  CharacterDetailsView,
  CharacterFactView,
  CharacterGlobalSummaryView,
  RelationshipCategoryCounts,
  SpeciesRefView,
} from "@app/shared";

export const SPECIES_REFS = {
  mutant: {
    id: "5b6f3c1e-8d2a-4c7e-9f10-2a3b4c5d6e7f",
    key: null,
    labels: { en: "Мутант", uk: "Мутант" },
  },
  witcher: {
    id: "0c9d8e7f-6a5b-4c3d-8e2f-1a0b9c8d7e6f",
    key: "witcher",
    labels: { en: "Witcher", uk: "Відьмак" },
  },
} as const satisfies Record<string, SpeciesRefView>;

type CharacterSummaryPage = {
  items: BookCharacterRosterItem[];
  page: number;
  pagesCount: number;
  pageSize: number;
  totalCount: number;
};

export function makeBookCharacterSummary(
  overrides: Partial<BookCharacterSummaryView> = {},
): BookCharacterSummaryView {
  return {
    bookId: "book-1",
    byImportance: { central: 1, episodic: 0, major: 0, mentioned: 0, supporting: 0 },
    favoritesCount: 0,
    povCount: 0,
    top: [],
    totalVisibleCharacters: 1,
    ...overrides,
  };
}

export function makeBookCharacterView(
  overrides: Partial<BookCharacterView> = {},
): BookCharacterView {
  return {
    appearanceNotes: null,
    appearanceNotesIsSpoiler: false,
    attitude: null,
    book: { cover: null, id: "book-1", series: null, title: "Останнє бажання" },
    bookId: "book-1",
    characterId: "char-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    description: null,
    descriptionIsSpoiler: false,
    displayName: null,
    displayNameIsSpoiler: false,
    firstAppearanceAudioSeconds: null,
    firstAppearanceChapter: null,
    firstAppearanceNote: null,
    firstAppearancePage: null,
    hiddenFields: [],
    id: "book-char-1",
    importance: "central",
    isPovCharacter: false,
    isUnreliableNarrator: false,
    isUnreliableNarratorSpoiler: false,
    narratorType: null,
    personalImpression: null,
    personalImpressionIsSpoiler: false,
    portrait: null,
    portraitIsSpoiler: false,
    roles: [],
    sortOrder: null,
    speciesOverride: null,
    speciesOverrideIsSpoiler: false,
    status: null,
    statusCustomText: null,
    statusIsSpoiler: false,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeCharacterAppearanceBook(
  overrides: Partial<CharacterAppearanceBook> = {},
): CharacterAppearanceBook {
  return {
    cover: null,
    id: "book-1",
    series: null,
    title: "Останнє бажання",
    ...overrides,
  };
}

export function makeCharacterBookExploreSummary(
  overrides: Partial<CharacterBookExploreSummaryView> = {},
): CharacterBookExploreSummaryView {
  return {
    bookId: "book-1",
    factsCount: 0,
    graph: { canExploreFamilyTree: false, canExplorePerson: false },
    notesCount: 0,
    relationships: {
      categoryCounts: makeRelationshipCategoryCounts(),
      relatedCharacterCount: 0,
      relationshipCount: 0,
    },
    ...overrides,
  };
}

export function makeCharacterCatalogItem(
  overrides: Partial<CharacterCatalogItemView> = {},
): CharacterCatalogItemView {
  return {
    ...makeCharacterGlobalSummary(),
    booksPreview: [],
    ...overrides,
  };
}

export function makeCharacterDetails(
  overrides: Partial<CharacterDetailsView> = {},
): CharacterDetailsView {
  return {
    aliases: [],
    appearances: [],
    archivedAt: null,
    avatar: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    customGender: null,
    entityKind: "individual",
    forms: [],
    gender: "unknown",
    globalAttitude: null,
    hiddenFields: [],
    id: "char-1",
    isFavorite: false,
    name: "Ґеральт",
    neutralDescription: null,
    pronouns: null,
    species: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeCharacterFact(overrides: Partial<CharacterFactView> = {}): CharacterFactView {
  return {
    chapter: "Розділ 3",
    createdAt: "2026-01-01T00:00:00.000Z",
    id: "fact-1",
    page: 42,
    text: "Носить два мечі: сталевий для людей і срібний для чудовиськ.",
    title: "Два мечі",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeCharacterGlobalSummary(
  overrides: Partial<CharacterGlobalSummaryView> = {},
): CharacterGlobalSummaryView {
  return {
    appearanceCount: 0,
    archivedAt: null,
    avatar: null,
    customGender: null,
    entityKind: "individual",
    gender: "unknown",
    globalAttitude: null,
    id: "char-1",
    isFavorite: false,
    name: "Ґеральт із Рівії",
    neutralDescription: null,
    pronouns: null,
    species: null,
    tags: [],
    ...overrides,
  };
}

export function makeCharacterSummary(
  overrides: Partial<BookCharacterRosterItem> = {},
): BookCharacterRosterItem {
  return {
    avatar: null,
    characterId: "char-1",
    descriptionPreview: null,
    displayName: null,
    entityKind: "individual",
    hiddenFields: [],
    id: "book-char-1",
    importance: "central",
    isFavorite: false,
    isPovCharacter: false,
    name: "Ґеральт",
    portrait: null,
    roles: [],
    species: null,
    status: null,
    statusCustomText: null,
    ...overrides,
  };
}

export function makeCharacterSummaryPage(
  items: BookCharacterRosterItem[],
  overrides: Partial<CharacterSummaryPage> = {},
): CharacterSummaryPage {
  return {
    items,
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: items.length,
    ...overrides,
  };
}

export function makeDeletionPreview(
  overrides: Partial<CharacterDeletionPreview> = {},
): CharacterDeletionPreview {
  return {
    aliasCount: 2,
    appearanceCount: 3,
    expectedImpact: "impact-fingerprint",
    factCount: 0,
    formCount: 0,
    groupCount: 0,
    hiddenScope: "included_uncounted",
    relationshipBookStateCount: 0,
    relationshipCount: 0,
    roleCount: 1,
    tagCount: 0,
    theoryCount: 0,
    unlinkedNoteCount: 0,
    ...overrides,
  };
}

export function makeDeletionResult(
  overrides: Partial<CharacterDeletionResult> = {},
): CharacterDeletionResult {
  return {
    characterId: "11111111-1111-4111-8111-111111111111",
    deletedAt: "2026-07-23T10:00:00.000Z",
    purgeAt: "2026-07-30T10:00:00.000Z",
    ...overrides,
  };
}

export function makeRelationshipCategoryCounts(
  overrides: Partial<RelationshipCategoryCounts["byCategory"]> = {},
): RelationshipCategoryCounts {
  const byCategory = {
    conflict: 0,
    custom: 0,
    family: 0,
    hierarchy: 0,
    mentorship: 0,
    romantic: 0,
    social: 0,
    supernatural: 0,
    ...overrides,
  };
  return {
    all: Object.values(byCategory).reduce((total, count) => total + count, 0),
    byCategory,
  };
}

export function makeUnlinkPreview(
  overrides: Partial<BookCharacterUnlinkPreview> = {},
): BookCharacterUnlinkPreview {
  return {
    aliasCount: 0,
    expectedImpact: "unlink-impact-fingerprint",
    factCount: 0,
    hiddenScope: "included_uncounted",
    retainedRelationshipBookStateCount: 0,
    roleCount: 0,
    unlinkedNoteCount: 0,
    ...overrides,
  };
}
