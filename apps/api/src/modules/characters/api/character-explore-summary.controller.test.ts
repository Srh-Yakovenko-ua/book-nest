import type {
  CharacterBookExploreSummaryView,
  CharacterExploreSummaryView,
  ReadingStatus,
  RelationshipCategory,
  RelationshipCategoryCounts,
  RelationshipDirectionality,
  UpsertRelationshipBookState,
} from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import {
  CharacterExploreSummaryViewSchema,
  CharacterGraphViewSchema,
  FamilyTreeGraphViewSchema,
  NoteViewSchema,
  PaginatedCharacterAggregateFactsSchema,
  PaginatedCharacterRelationshipGroupsViewSchema,
  PaginatedNotesSchema,
} from "@app/shared";
import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { NOTE_PURGE_QUEUE_NAME } from "../../notes/domain/note-purge.js";
import { NotesModule } from "../../notes/notes.module.js";
import { CharactersModule } from "../characters.module.js";
import { CHARACTER_PURGE_QUEUE_NAME } from "../domain/character-purge.js";

type AppearanceIds = { bookId: string; characterId: string };

type BookCounts = Omit<CharacterBookExploreSummaryView, "bookId" | "graph">;

type BookSeed = { currentPage?: number; readingStatus?: ReadingStatus; title?: string };

type CatalogType = keyof typeof CATALOG;

type CharacterSeedCase = {
  label: string;
  seedCharacter: (token: string) => Promise<string>;
};

type EdgeSeed = {
  source: string;
  states: StateSeed[];
  target: string;
  type: CatalogType;
};

type FamilyCase = { harryIs: "source" | "target"; label: string; type: CatalogType };

type NoteSeed = { characterIds: string[]; isSpoiler?: boolean; text: string };

type Pair = { bookId: string; harry: string; ron: string };

type StateSeed = Partial<UpsertRelationshipBookState> & { bookId: string };

const CATALOG = {
  ally_of: { category: "social", directionality: "symmetric" },
  biological_parent_of: { category: "family", directionality: "directed" },
  friend_of: { category: "social", directionality: "symmetric" },
  mentor_of: { category: "mentorship", directionality: "directed" },
  rival_of: { category: "conflict", directionality: "symmetric" },
  sibling_of: { category: "family", directionality: "symmetric" },
  spouse_of: { category: "family", directionality: "symmetric" },
} as const satisfies Record<
  string,
  { category: RelationshipCategory; directionality: RelationshipDirectionality }
>;

const FIXTURE = {
  characterNotFoundCode: "character_not_found",
  introducedPage: 200,
  missingId: "99999999-9999-4999-8999-999999999999",
  pageAfterIntroduction: 250,
  pageBeforeIntroduction: 50,
  pagesCount: 500,
} as const;

const GRAPH = {
  both: { canExploreFamilyTree: true, canExplorePerson: true },
  none: { canExploreFamilyTree: false, canExplorePerson: false },
  personOnly: { canExploreFamilyTree: false, canExplorePerson: true },
} as const satisfies Record<string, CharacterBookExploreSummaryView["graph"]>;

const NO_CATEGORY_COUNTS: Record<RelationshipCategory, number> = {
  conflict: 0,
  custom: 0,
  family: 0,
  hierarchy: 0,
  mentorship: 0,
  romantic: 0,
  social: 0,
  supernatural: 0,
};

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, CharactersModule, NotesModule],
    [
      { provide: getQueueToken(CHARACTER_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(NOTE_PURGE_QUEUE_NAME), useValue: queueStub },
    ],
  );
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(() => {
  context.reset();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

function authed(method: "delete" | "get" | "post", path: string, token: string): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

function bookRow(
  bookId: string,
  overrides: Partial<Omit<CharacterBookExploreSummaryView, "bookId">> = {},
): CharacterBookExploreSummaryView {
  return {
    bookId,
    factsCount: 0,
    graph: GRAPH.none,
    notesCount: 0,
    relationships: {
      categoryCounts: categoryCounts(0),
      relatedCharacterCount: 0,
      relationshipCount: 0,
    },
    ...overrides,
  };
}

function categoryCounts(
  all: number,
  nonZero: Partial<Record<RelationshipCategory, number>> = {},
): RelationshipCategoryCounts {
  return { all, byCategory: { ...NO_CATEGORY_COUNTS, ...nonZero } };
}

function countsOf({
  factsCount,
  notesCount,
  relationships,
}: CharacterBookExploreSummaryView): BookCounts {
  return { factsCount, notesCount, relationships };
}

async function createBook(
  token: string,
  { currentPage, readingStatus = "finished", title = "Philosopher's Stone" }: BookSeed = {},
): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "J. K. Rowling" }],
    ownershipStatus: "owned",
    pagesCount: FIXTURE.pagesCount,
    title,
    ...(currentPage === undefined
      ? { readingStatus }
      : { readingProgress: { currentPage }, readingStatus: "reading" }),
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCharacter(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/characters", token).send({ character: { name } });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createEdge(
  token: string,
  { source, states, target, type }: EdgeSeed,
): Promise<void> {
  const res = await authed("post", "/api/character-relationships", token).send({
    ...CATALOG[type],
    initialBookStates: states,
    sourceCharacterId: source,
    targetCharacterId: target,
    type,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

async function createNote(token: string, bookId: string, note: NoteSeed): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/notes`, token).send(note);
  expect(res.status).toBe(HttpStatus.CREATED);
  return NoteViewSchema.parse(res.body).id;
}

async function getSummary(
  token: string,
  characterId: string,
): Promise<CharacterExploreSummaryView> {
  const res = await authed("get", summaryPath(characterId), token);
  expect(res.status).toBe(HttpStatus.OK);
  return CharacterExploreSummaryViewSchema.parse(res.body);
}

async function insertFacts(ids: AppearanceIds, titles: readonly string[]): Promise<void> {
  const appearance = await prisma.bookCharacter.findFirstOrThrow({
    select: { id: true },
    where: ids,
  });
  await prisma.characterFact.createMany({
    data: titles.map((title) => ({
      bookCharacterId: appearance.id,
      text: `${title} in detail`,
      title,
    })),
  });
}

async function linkToBook(token: string, bookId: string, characterIds: string[]): Promise<void> {
  for (const characterId of characterIds) {
    const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
      bookProfile: {},
      characterId,
      mode: "existing",
    });
    expect(res.status).toBe(HttpStatus.CREATED);
  }
}

async function listedTotals(
  token: string,
  { bookId, characterId }: AppearanceIds,
): Promise<BookCounts> {
  const facts = await authed("get", `/api/characters/${characterId}/facts`, token).query({
    bookId,
  });
  expect(facts.status).toBe(HttpStatus.OK);
  const notes = await authed("get", "/api/notes/books", token).query({
    book: bookId,
    contextCharacterId: characterId,
  });
  expect(notes.status).toBe(HttpStatus.OK);
  const groups = await authed("get", "/api/character-relationships/groups", token).query({
    characterId,
    contextBookId: bookId,
  });
  expect(groups.status).toBe(HttpStatus.OK);
  const groupsPage = PaginatedCharacterRelationshipGroupsViewSchema.parse(groups.body);
  return {
    factsCount: PaginatedCharacterAggregateFactsSchema.parse(facts.body).totalCount,
    notesCount: PaginatedNotesSchema.parse(notes.body).totalCount,
    relationships: {
      categoryCounts: groupsPage.categoryCounts,
      relatedCharacterCount: groupsPage.totalCount,
      relationshipCount: groupsPage.relationshipCount,
    },
  };
}

async function openedGraphFlags(
  token: string,
  { bookId, characterId }: AppearanceIds,
): Promise<CharacterBookExploreSummaryView["graph"]> {
  const path = `/api/books/${bookId}/character-graph`;
  const person = await authed("get", path, token).query({ focusCharacterId: characterId });
  expect(person.status).toBe(HttpStatus.OK);
  const tree = await authed("get", path, token).query({
    focusCharacterId: characterId,
    projection: "family_tree",
  });
  expect(tree.status).toBe(HttpStatus.OK);
  return {
    canExploreFamilyTree: FamilyTreeGraphViewSchema.parse(tree.body).edges.length > 0,
    canExplorePerson: CharacterGraphViewSchema.parse(person.body).edges.some(
      (edge) => edge.source === characterId || edge.target === characterId,
    ),
  };
}

function rowOf(
  summary: CharacterExploreSummaryView,
  bookId: string,
): CharacterBookExploreSummaryView {
  const row = summary.books.find((candidate) => candidate.bookId === bookId);
  if (row === undefined) {
    throw new Error(`book ${bookId} has no row in the summary`);
  }
  return row;
}

async function seedPair(token: string, seed: BookSeed = {}): Promise<Pair> {
  const bookId = await createBook(token, seed);
  const harry = await createCharacter(token, "Harry");
  const ron = await createCharacter(token, "Ron");
  await linkToBook(token, bookId, [harry, ron]);
  return { bookId, harry, ron };
}

async function softDelete(token: string, path: string): Promise<void> {
  const res = await authed("delete", path, token);
  expect(res.status).toBe(HttpStatus.OK);
}

function sortedByBook(
  rows: readonly CharacterBookExploreSummaryView[],
): CharacterBookExploreSummaryView[] {
  return [...rows].sort((left, right) => left.bookId.localeCompare(right.bookId));
}

function summaryPath(characterId: string): string {
  return `/api/characters/${characterId}/explore-summary`;
}

describe("GET /api/characters/:characterId/explore-summary appearances", () => {
  it("returns no rows for a character without books", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const harry = await createCharacter(accessToken, "Harry");

    const res = await authed("get", summaryPath(harry), accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({ books: [], characterId: harry });
  });

  it("returns a zero row for the only book when it has nothing to explore", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry } = await seedPair(accessToken);

    const res = await authed("get", summaryPath(harry), accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({ books: [bookRow(bookId)], characterId: harry });
  });

  it("returns one row per book and keeps the books with nothing to explore", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry } = await seedPair(accessToken);
    const chamber = await createBook(accessToken, { title: "Chamber of Secrets" });
    const azkaban = await createBook(accessToken, { title: "Prisoner of Azkaban" });
    await linkToBook(accessToken, chamber, [harry]);
    await linkToBook(accessToken, azkaban, [harry]);
    await insertFacts({ bookId: chamber, characterId: harry }, ["Speaks Parseltongue"]);

    const { books } = await getSummary(accessToken, harry);

    expect(sortedByBook(books)).toEqual(
      sortedByBook([bookRow(stone), bookRow(chamber, { factsCount: 1 }), bookRow(azkaban)]),
    );
  });

  it("leaves out a book in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry } = await seedPair(accessToken);
    const trashed = await createBook(accessToken, { title: "Chamber of Secrets" });
    await linkToBook(accessToken, trashed, [harry]);
    await insertFacts({ bookId: trashed, characterId: harry }, ["Trashed with its book"]);
    await softDelete(accessToken, `/api/books/${trashed}`);

    const { books } = await getSummary(accessToken, harry);

    expect(books).toEqual([bookRow(stone)]);
  });
});

describe("GET /api/characters/:characterId/explore-summary reader sources", () => {
  it("leaves out a book the reader has not started", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry } = await seedPair(accessToken);
    const unread = await createBook(accessToken, {
      readingStatus: "not_started",
      title: "Deathly Hallows",
    });
    await linkToBook(accessToken, unread, [harry]);
    await insertFacts({ bookId: unread, characterId: harry }, ["Walks into the forest"]);

    const { books } = await getSummary(accessToken, harry);

    expect(books).toEqual([bookRow(stone)]);
  });
});

describe("GET /api/characters/:characterId/explore-summary counts", () => {
  it("counts the character's facts separately in each book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry, ron } = await seedPair(accessToken);
    const chamber = await createBook(accessToken, { title: "Chamber of Secrets" });
    await linkToBook(accessToken, chamber, [harry]);
    await insertFacts({ bookId: stone, characterId: harry }, ["Scar", "Seeker", "Vault 687"]);
    await insertFacts({ bookId: stone, characterId: ron }, ["Plays chess"]);
    await insertFacts({ bookId: chamber, characterId: harry }, ["Speaks Parseltongue"]);

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, stone).factsCount).toBe(3);
    expect(rowOf(summary, chamber).factsCount).toBe(1);
  });

  it("counts only the notes linked to the character in each book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry, ron } = await seedPair(accessToken);
    const chamber = await createBook(accessToken, { title: "Chamber of Secrets" });
    await linkToBook(accessToken, chamber, [harry]);
    await createNote(accessToken, stone, { characterIds: [harry], text: "Catches the key" });
    await createNote(accessToken, stone, { characterIds: [ron], text: "Wins the chess game" });
    await createNote(accessToken, stone, { characterIds: [], text: "The hall has a false sky" });
    await createNote(accessToken, chamber, { characterIds: [harry], text: "Hears the voice" });
    await createNote(accessToken, chamber, { characterIds: [harry], text: "Finds the diary" });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, stone).notesCount).toBe(1);
    expect(rowOf(summary, chamber).notesCount).toBe(2);
  });

  it("includes the reader's own spoiler note", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry } = await seedPair(accessToken);
    await createNote(accessToken, bookId, { characterIds: [harry], text: "Catches the key" });
    await createNote(accessToken, bookId, {
      characterIds: [harry],
      isSpoiler: true,
      text: "Quirrell burns at his touch",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId).notesCount).toBe(2);
  });

  it("counts a note linked to two characters once", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    await createNote(accessToken, bookId, {
      characterIds: [harry, ron],
      text: "They fight the troll together",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId).notesCount).toBe(1);
  });

  it("counts two relationships with the same character as one related character", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    const dumbledore = await createCharacter(accessToken, "Dumbledore");
    await linkToBook(accessToken, bookId, [dumbledore]);
    const states = [{ bookId }];
    await createEdge(accessToken, { source: harry, states, target: ron, type: "friend_of" });
    await createEdge(accessToken, { source: ron, states, target: harry, type: "rival_of" });
    await createEdge(accessToken, { source: dumbledore, states, target: harry, type: "mentor_of" });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId).relationships).toEqual({
      categoryCounts: categoryCounts(3, { conflict: 1, mentorship: 1, social: 1 }),
      relatedCharacterCount: 2,
      relationshipCount: 3,
    });
  });

  it("counts a relationship with a masked type in all and under no category", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId, isTypeSpoiler: true }],
      target: ron,
      type: "sibling_of",
    });

    const res = await authed("get", summaryPath(harry), accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({
      books: [
        bookRow(bookId, {
          graph: GRAPH.personOnly,
          relationships: {
            categoryCounts: categoryCounts(1),
            relatedCharacterCount: 1,
            relationshipCount: 1,
          },
        }),
      ],
      characterId: harry,
    });
  });

  it("agrees with the list totals and with both graphs the reader can open", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry, ron } = await seedPair(accessToken);
    const chamber = await createBook(accessToken, { title: "Chamber of Secrets" });
    const azkaban = await createBook(accessToken, { title: "Prisoner of Azkaban" });
    const dumbledore = await createCharacter(accessToken, "Dumbledore");
    await linkToBook(accessToken, stone, [dumbledore]);
    await linkToBook(accessToken, chamber, [harry, ron]);
    await linkToBook(accessToken, azkaban, [harry, dumbledore]);
    await insertFacts({ bookId: stone, characterId: harry }, ["Scar", "Seeker"]);
    await insertFacts({ bookId: chamber, characterId: harry }, ["Speaks Parseltongue"]);
    await createNote(accessToken, stone, { characterIds: [harry, ron], text: "The troll" });
    await createNote(accessToken, stone, {
      characterIds: [harry],
      isSpoiler: true,
      text: "Quirrell burns at his touch",
    });
    const trashedNote = await createNote(accessToken, stone, {
      characterIds: [harry],
      text: "Written by mistake",
    });
    await softDelete(accessToken, `/api/notes/${trashedNote}`);
    await createNote(accessToken, chamber, { characterIds: [harry], text: "Finds the diary" });
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId: stone }, { bookId: chamber }],
      target: ron,
      type: "friend_of",
    });
    await createEdge(accessToken, {
      source: ron,
      states: [{ bookId: stone }],
      target: harry,
      type: "rival_of",
    });
    await createEdge(accessToken, {
      source: dumbledore,
      states: [{ bookId: stone, isTypeSpoiler: true }],
      target: harry,
      type: "mentor_of",
    });
    await createEdge(accessToken, {
      source: harry,
      states: [
        { bookId: stone, hideRelationshipAsSpoiler: true },
        { bookId: azkaban, hideRelationshipAsSpoiler: true },
      ],
      target: dumbledore,
      type: "ally_of",
    });
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId: chamber }],
      target: ron,
      type: "sibling_of",
    });

    const listed = [
      await listedTotals(accessToken, { bookId: stone, characterId: harry }),
      await listedTotals(accessToken, { bookId: chamber, characterId: harry }),
      await listedTotals(accessToken, { bookId: azkaban, characterId: harry }),
    ];
    const opened = [
      await openedGraphFlags(accessToken, { bookId: stone, characterId: harry }),
      await openedGraphFlags(accessToken, { bookId: chamber, characterId: harry }),
      await openedGraphFlags(accessToken, { bookId: azkaban, characterId: harry }),
    ];
    const summary = await getSummary(accessToken, harry);

    expect(listed).toEqual([
      {
        factsCount: 2,
        notesCount: 2,
        relationships: {
          categoryCounts: categoryCounts(3, { conflict: 1, social: 1 }),
          relatedCharacterCount: 2,
          relationshipCount: 3,
        },
      },
      {
        factsCount: 1,
        notesCount: 1,
        relationships: {
          categoryCounts: categoryCounts(2, { family: 1, social: 1 }),
          relatedCharacterCount: 1,
          relationshipCount: 2,
        },
      },
      {
        factsCount: 0,
        notesCount: 0,
        relationships: {
          categoryCounts: categoryCounts(0),
          relatedCharacterCount: 0,
          relationshipCount: 0,
        },
      },
    ]);
    expect(opened).toEqual([GRAPH.personOnly, GRAPH.both, GRAPH.none]);
    const rows = [rowOf(summary, stone), rowOf(summary, chamber), rowOf(summary, azkaban)];
    expect(rows.map(countsOf)).toEqual(listed);
    expect(rows.map((row) => row.graph)).toEqual(opened);
  });
});

describe("GET /api/characters/:characterId/explore-summary graph flags", () => {
  it("opens only the person graph for a social relationship", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId }],
      target: ron,
      type: "friend_of",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId).graph).toEqual(GRAPH.personOnly);
  });

  const FAMILY_CASES: FamilyCase[] = [
    { harryIs: "source", label: "a sibling", type: "sibling_of" },
    { harryIs: "source", label: "a spouse", type: "spouse_of" },
    { harryIs: "source", label: "a child", type: "biological_parent_of" },
    { harryIs: "target", label: "a parent", type: "biological_parent_of" },
  ];

  it.each(FAMILY_CASES)(
    "opens both graphs for a character with only $label",
    async ({ harryIs, type }) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const { bookId, harry, ron } = await seedPair(accessToken);
      const participants =
        harryIs === "source" ? { source: harry, target: ron } : { source: ron, target: harry };
      await createEdge(accessToken, { ...participants, states: [{ bookId }], type });

      const summary = await getSummary(accessToken, harry);

      expect(rowOf(summary, bookId).graph).toEqual(GRAPH.both);
    },
  );

  it("opens only the person graph for a family relationship with a masked type", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    await createEdge(accessToken, {
      source: ron,
      states: [{ bookId, isTypeSpoiler: true }],
      target: harry,
      type: "biological_parent_of",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId).graph).toEqual(GRAPH.personOnly);
  });

  it("returns a zero row for a relationship hidden entirely as a spoiler", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken);
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId, hideRelationshipAsSpoiler: true }],
      target: ron,
      type: "sibling_of",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId)).toEqual(bookRow(bookId));
  });

  it("returns a zero row for a relationship introduced beyond the reader's progress", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, harry, ron } = await seedPair(accessToken, {
      currentPage: FIXTURE.pageBeforeIntroduction,
    });
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId, introducedPage: FIXTURE.introducedPage }],
      target: ron,
      type: "sibling_of",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, bookId)).toEqual(bookRow(bookId));
  });

  it("judges the introduction marker by the progress in its own book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const {
      bookId: ahead,
      harry,
      ron,
    } = await seedPair(accessToken, {
      currentPage: FIXTURE.pageAfterIntroduction,
    });
    const behind = await createBook(accessToken, {
      currentPage: FIXTURE.pageBeforeIntroduction,
      title: "Chamber of Secrets",
    });
    await linkToBook(accessToken, behind, [harry, ron]);
    await createEdge(accessToken, {
      source: harry,
      states: [
        { bookId: ahead, introducedPage: FIXTURE.introducedPage },
        { bookId: behind, introducedPage: FIXTURE.introducedPage },
      ],
      target: ron,
      type: "sibling_of",
    });

    const summary = await getSummary(accessToken, harry);

    expect(rowOf(summary, ahead).graph).toEqual(GRAPH.both);
    expect(rowOf(summary, behind).graph).toEqual(GRAPH.none);
  });

  it("keeps a relationship of one book out of the row of another", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: stone, harry, ron } = await seedPair(accessToken);
    const chamber = await createBook(accessToken, { title: "Chamber of Secrets" });
    await linkToBook(accessToken, chamber, [harry, ron]);
    await createEdge(accessToken, {
      source: harry,
      states: [{ bookId: chamber }],
      target: ron,
      type: "sibling_of",
    });

    const { books } = await getSummary(accessToken, harry);

    expect(sortedByBook(books)).toEqual(
      sortedByBook([
        bookRow(stone),
        bookRow(chamber, {
          graph: GRAPH.both,
          relationships: {
            categoryCounts: categoryCounts(1, { family: 1 }),
            relatedCharacterCount: 1,
            relationshipCount: 1,
          },
        }),
      ]),
    );
  });
});

describe("GET /api/characters/:characterId/explore-summary access", () => {
  const UNREACHABLE_CHARACTERS: CharacterSeedCase[] = [
    {
      label: "another reader's character",
      seedCharacter: async () => {
        const stranger = await context.registerVerifyAndLogin();
        const { harry } = await seedPair(stranger.accessToken);
        return harry;
      },
    },
    {
      label: "a character in the trash",
      seedCharacter: async (token) => {
        const { harry } = await seedPair(token);
        const preview = await authed("get", `/api/characters/${harry}/deletion-preview`, token);
        expect(preview.status).toBe(HttpStatus.OK);
        await softDelete(
          token,
          `/api/characters/${harry}?confirm=true&expectedImpact=${encodeURIComponent(preview.body.expectedImpact)}`,
        );
        return harry;
      },
    },
    { label: "an unknown character id", seedCharacter: () => Promise.resolve(FIXTURE.missingId) },
  ];

  it.each(UNREACHABLE_CHARACTERS)("answers 404 for $label", async ({ seedCharacter }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const characterId = await seedCharacter(accessToken);

    const res = await authed("get", summaryPath(characterId), accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body).toMatchObject({ code: FIXTURE.characterNotFoundCode });
  });

  it("rejects a character id that is not a UUID", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await authed("get", summaryPath("not-a-uuid"), accessToken);

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("rejects a request without a token", async () => {
    const res = await request(app.getHttpServer()).get(summaryPath(FIXTURE.missingId));

    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });
});
