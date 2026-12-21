import type {
  CharacterRelationshipGroupView,
  PaginatedCharacterRelationshipGroupsView,
  RelationshipCategory,
  RelationshipDirectionality,
  UpsertRelationshipBookState,
} from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import {
  CHARACTER_ERROR_CODES,
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  PaginatedCharacterRelationshipGroupsViewSchema,
  PaginatedCharacterRelationshipListViewSchema,
  RelationshipCategorySchema,
} from "@app/shared";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { SeriesModule } from "../../series/series.module.js";
import { CharactersModule } from "../characters.module.js";

const PATHS = {
  groups: "/api/character-relationships/groups",
  relationships: "/api/character-relationships",
} as const;

const CATALOG = {
  ally_of: { category: "social", directionality: "symmetric" },
  companion_of: { category: "social", directionality: "symmetric" },
  distrusts: { category: "social", directionality: "directed" },
  enemy_of: { category: "conflict", directionality: "symmetric" },
  friend_of: { category: "social", directionality: "symmetric" },
  mentor_of: { category: "mentorship", directionality: "directed" },
  rival_of: { category: "conflict", directionality: "symmetric" },
} as const satisfies Record<
  string,
  { category: RelationshipCategory; directionality: RelationshipDirectionality }
>;

type CatalogType = keyof typeof CATALOG;

type Circle = {
  cob: string;
  cobEnemy: string;
  ged: string;
  jasper: string;
  jasperFriend: string;
  jasperRival: string;
  vetch: string;
  vetchFriend: string;
};

type EdgeSeed = {
  isCanonical?: boolean;
  source: string;
  sourceLabel?: string;
  states?: StateSeed[];
  target: string;
  targetLabel?: string;
  type: CatalogType;
};

type GroupsQuery = Record<string, number | string>;

type GroupSummary = { counterpartId: string; relationshipIds: string[] };

type NarrowedBooks = {
  ged: string;
  scopeBookId: string;
  secondBookId: string;
  sharedEdge: string;
  tenar: string;
};

type PagedCircle = { arya: GroupSummary; bran: GroupSummary; hub: string; tom: GroupSummary };

type StateSeed = Partial<UpsertRelationshipBookState> & { bookId: string };

type TwoBooks = { ged: string; tehanuBookId: string; tenar: string; tenarEdge: string };

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, SeriesModule, CharactersModule]);
  app = context.app;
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

function authed(method: "get" | "post", path: string, token: string): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

function categoryCounts(
  all: number,
  nonZero: Partial<Record<RelationshipCategory, number>> = {},
): { all: number; byCategory: Record<string, number> } {
  return {
    all,
    byCategory: Object.fromEntries(
      RelationshipCategorySchema.options.map((category) => [category, nonZero[category] ?? 0]),
    ),
  };
}

async function createBook(
  token: string,
  { currentPage, title }: { currentPage?: number; title: string },
): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Ursula K. Le Guin" }],
    ownershipStatus: "owned",
    pagesCount: 500,
    title,
    ...readingFields(currentPage),
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCast<const Names extends readonly string[]>(
  token: string,
  names: Names,
): Promise<{ [Index in keyof Names]: string }> {
  const ids: string[] = [];
  for (const name of names) {
    ids.push(await createCharacter(token, name));
  }
  return ids as { [Index in keyof Names]: string };
}

async function createCharacter(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/characters", token).send({ character: { name } });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createEdge(token: string, seed: EdgeSeed): Promise<string> {
  for (const state of seed.states ?? []) {
    await ensureLinkedToBook(token, state.bookId, [seed.source, seed.target]);
  }
  const res = await authed("post", PATHS.relationships, token).send({
    ...CATALOG[seed.type],
    initialBookStates: seed.states ?? [],
    isCanonical: seed.isCanonical,
    sourceCharacterId: seed.source,
    sourceLabel: seed.sourceLabel,
    targetCharacterId: seed.target,
    targetLabel: seed.targetLabel,
    type: seed.type,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function ensureLinkedToBook(
  token: string,
  bookId: string,
  characterIds: string[],
): Promise<void> {
  for (const characterId of characterIds) {
    const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
      bookProfile: {},
      characterId,
      mode: "existing",
    });
    if (res.status === HttpStatus.CONFLICT) {
      expect(res.body.code).toBe(CHARACTER_ERROR_CODES.alreadyLinkedToBook);
      continue;
    }
    expect(res.status).toBe(HttpStatus.CREATED);
  }
}

function groupOf(
  page: PaginatedCharacterRelationshipGroupsView,
  counterpartId: string,
): CharacterRelationshipGroupView {
  const group = page.items.find((candidate) => candidate.counterpart.id === counterpartId);
  if (group === undefined) {
    throw new Error(`counterpart ${counterpartId} has no group on the page`);
  }
  return group;
}

async function groupsPage(
  token: string,
  query: GroupsQuery,
): Promise<PaginatedCharacterRelationshipGroupsView> {
  const res = await groupsRequest(token, query);
  expect(res.status).toBe(HttpStatus.OK);
  return PaginatedCharacterRelationshipGroupsViewSchema.parse(res.body);
}

function groupsRequest(token: string, query: GroupsQuery): request.Test {
  return authed("get", PATHS.groups, token).query(query);
}

function includesErrorOn(field: string): unknown {
  return expect.arrayContaining([expect.objectContaining({ field, message: expect.any(String) })]);
}

function pageOfTwo(characterId: string, pageNumber: number): GroupsQuery {
  return { characterId, pageNumber, pageSize: 2 };
}

function readingFields(currentPage: number | undefined): Record<string, unknown> {
  if (currentPage === undefined) {
    return {};
  }
  return { readingProgress: { currentPage }, readingStatus: "reading" };
}

function relationshipIdsOf(group: CharacterRelationshipGroupView): string[] {
  return group.relationships.map((item) => item.relationship.id);
}

async function seedCircle(token: string): Promise<Circle> {
  const [ged, cob, jasper, vetch] = await createCast(token, ["Ged", "Cob", "Jasper", "Vetch"]);
  const vetchFriend = await createEdge(token, { source: ged, target: vetch, type: "friend_of" });
  const jasperRival = await createEdge(token, { source: ged, target: jasper, type: "rival_of" });
  const cobEnemy = await createEdge(token, { source: cob, target: ged, type: "enemy_of" });
  const jasperFriend = await createEdge(token, {
    source: jasper,
    target: ged,
    type: "friend_of",
  });
  return { cob, cobEnemy, ged, jasper, jasperFriend, jasperRival, vetch, vetchFriend };
}

async function seedHiddenMentorship(
  token: string,
): Promise<{ bookId: string; edgeId: string; ged: string; ogion: string }> {
  const bookId = await createBook(token, { currentPage: 60, title: "Tales from Earthsea" });
  const [ogion, ged] = await createCast(token, ["Ogion", "Ged"]);
  const edgeId = await createEdge(token, {
    isCanonical: true,
    source: ogion,
    sourceLabel: "master",
    states: [
      {
        bookId,
        description: "Dies on the mountain",
        isDescriptionSpoiler: true,
        isTypeSpoiler: true,
      },
    ],
    target: ged,
    targetLabel: "apprentice",
    type: "mentor_of",
  });
  return { bookId, edgeId, ged, ogion };
}

async function seedNarrowedBooks(
  token: string,
  {
    secondBookPage = 100,
    secondState = {},
  }: { secondBookPage?: number; secondState?: Partial<UpsertRelationshipBookState> } = {},
): Promise<NarrowedBooks> {
  const scopeBookId = await createBook(token, { title: "Tehanu" });
  const secondBookId = await createBook(token, {
    currentPage: secondBookPage,
    title: "The Farthest Shore",
  });
  const [ged, tenar, lebannen] = await createCast(token, ["Ged", "Tenar", "Lebannen"]);
  const sharedEdge = await createEdge(token, {
    source: ged,
    states: [{ bookId: scopeBookId }, { ...secondState, bookId: secondBookId }],
    target: tenar,
    type: "friend_of",
  });
  await createEdge(token, {
    source: ged,
    states: [{ bookId: scopeBookId }],
    target: lebannen,
    type: "mentor_of",
  });
  return { ged, scopeBookId, secondBookId, sharedEdge, tenar };
}

async function seedPagedCircle(token: string): Promise<PagedCircle> {
  const [hub, arya, bran, tom] = await createCast(token, ["Mia", "Arya", "Bran", "Tom"]);
  const aryaFriend = await createEdge(token, { source: hub, target: arya, type: "friend_of" });
  const branAlly = await createEdge(token, { source: bran, target: hub, type: "ally_of" });
  const tomCompanion = await createEdge(token, {
    source: tom,
    target: hub,
    type: "companion_of",
  });
  const aryaRival = await createEdge(token, { source: arya, target: hub, type: "rival_of" });
  const branEnemy = await createEdge(token, { source: hub, target: bran, type: "enemy_of" });
  const tomDistrust = await createEdge(token, { source: hub, target: tom, type: "distrusts" });
  const branMentor = await createEdge(token, { source: bran, target: hub, type: "mentor_of" });
  return {
    arya: { counterpartId: arya, relationshipIds: [aryaFriend, aryaRival] },
    bran: { counterpartId: bran, relationshipIds: [branAlly, branEnemy, branMentor] },
    hub,
    tom: { counterpartId: tom, relationshipIds: [tomCompanion, tomDistrust] },
  };
}

async function seedTwoBooks(token: string): Promise<TwoBooks> {
  const tehanuBookId = await createBook(token, { currentPage: 100, title: "Tehanu" });
  const shoreBookId = await createBook(token, { title: "The Farthest Shore" });
  const [ged, tenar, lebannen] = await createCast(token, ["Ged", "Tenar", "Lebannen"]);
  const tenarEdge = await createEdge(token, {
    source: ged,
    states: [{ bookId: tehanuBookId }],
    target: tenar,
    type: "friend_of",
  });
  await createEdge(token, {
    source: ged,
    states: [{ bookId: shoreBookId }],
    target: lebannen,
    type: "mentor_of",
  });
  return { ged, tehanuBookId, tenar, tenarEdge };
}

function sorted(values: string[]): string[] {
  return [...values].sort();
}

function summarize(page: PaginatedCharacterRelationshipGroupsView): GroupSummary[] {
  return page.items.map((group) => ({
    counterpartId: group.counterpart.id,
    relationshipIds: relationshipIdsOf(group),
  }));
}

function unordered(groups: GroupSummary[]): GroupSummary[] {
  return groups
    .map((group) => ({ ...group, relationshipIds: sorted(group.relationshipIds) }))
    .sort((left, right) => left.counterpartId.localeCompare(right.counterpartId));
}

describe("GET /api/character-relationships/groups grouping", () => {
  it("returns one group per counterpart holding all of its relationships", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.ged });

    expect(unordered(summarize(page))).toEqual(
      unordered([
        { counterpartId: fixture.cob, relationshipIds: [fixture.cobEnemy] },
        {
          counterpartId: fixture.jasper,
          relationshipIds: [fixture.jasperRival, fixture.jasperFriend],
        },
        { counterpartId: fixture.vetch, relationshipIds: [fixture.vetchFriend] },
      ]),
    );
  });

  it("counts counterparts in totalCount and relationships in relationshipCount", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.ged });

    expect({ relationshipCount: page.relationshipCount, totalCount: page.totalCount }).toEqual({
      relationshipCount: 4,
      totalCount: 3,
    });
  });

  it("returns the other participant as the counterpart on either side of the edge", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.ged });

    const counterparts = [fixture.cob, fixture.vetch].map((id) => groupOf(page, id).counterpart);
    expect(counterparts).toEqual([
      { avatar: null, gender: "unknown", id: fixture.cob, name: "Cob" },
      { avatar: null, gender: "unknown", id: fixture.vetch, name: "Vetch" },
    ]);
  });

  it("keeps two characters with the same name as two groups", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const [ged, vetch, namesake] = await createCast(accessToken, ["Ged", "Vetch", "Vetch"]);
    const vetchEdge = await createEdge(accessToken, {
      source: ged,
      target: vetch,
      type: "friend_of",
    });
    const namesakeEdge = await createEdge(accessToken, {
      source: namesake,
      target: ged,
      type: "rival_of",
    });

    const page = await groupsPage(accessToken, { characterId: ged });

    expect({ groups: unordered(summarize(page)), totalCount: page.totalCount }).toEqual({
      groups: unordered([
        { counterpartId: vetch, relationshipIds: [vetchEdge] },
        { counterpartId: namesake, relationshipIds: [namesakeEdge] },
      ]),
      totalCount: 2,
    });
  });

  it("orders groups whose counterparts share a name by counterpart id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const [ged, vetch, namesake] = await createCast(accessToken, ["Ged", "Vetch", "Vetch"]);
    await createEdge(accessToken, { source: ged, target: vetch, type: "friend_of" });
    await createEdge(accessToken, { source: ged, target: namesake, type: "friend_of" });

    const page = await groupsPage(accessToken, { characterId: ged });

    expect(page.items.map((group) => group.counterpart.id)).toEqual(sorted([vetch, namesake]));
  });
});

describe("GET /api/character-relationships/groups filters", () => {
  it("keeps only matching relationships in a group and drops counterparts without one", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, {
      categories: "conflict",
      characterId: fixture.ged,
    });

    expect(unordered(summarize(page))).toEqual(
      unordered([
        { counterpartId: fixture.cob, relationshipIds: [fixture.cobEnemy] },
        { counterpartId: fixture.jasper, relationshipIds: [fixture.jasperRival] },
      ]),
    );
  });

  it("counts only the matching counterparts and relationships", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, {
      categories: "conflict",
      characterId: fixture.ged,
    });

    expect({ relationshipCount: page.relationshipCount, totalCount: page.totalCount }).toEqual({
      relationshipCount: 2,
      totalCount: 2,
    });
  });
});

describe("GET /api/character-relationships/groups pagination", () => {
  it("keeps each group whole on its page and starts the next page with the next group", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedPagedCircle(accessToken);

    const first = await groupsPage(accessToken, pageOfTwo(fixture.hub, 1));
    const second = await groupsPage(accessToken, pageOfTwo(fixture.hub, 2));

    expect([summarize(first), summarize(second)]).toEqual([
      [fixture.arya, fixture.bran],
      [fixture.tom],
    ]);
  });

  it("lists every group and every relationship exactly once across pages", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedPagedCircle(accessToken);

    const first = await groupsPage(accessToken, pageOfTwo(fixture.hub, 1));
    const second = await groupsPage(accessToken, pageOfTwo(fixture.hub, 2));
    const groups = [...summarize(first), ...summarize(second)];

    expect({
      counterpartIds: sorted(groups.map((group) => group.counterpartId)),
      relationshipIds: sorted(groups.flatMap((group) => group.relationshipIds)),
    }).toEqual({
      counterpartIds: sorted([
        fixture.arya.counterpartId,
        fixture.bran.counterpartId,
        fixture.tom.counterpartId,
      ]),
      relationshipIds: sorted([
        ...fixture.arya.relationshipIds,
        ...fixture.bran.relationshipIds,
        ...fixture.tom.relationshipIds,
      ]),
    });
  });

  it("returns the pages in the same order as a single page holding every group", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedPagedCircle(accessToken);

    const first = await groupsPage(accessToken, pageOfTwo(fixture.hub, 1));
    const second = await groupsPage(accessToken, pageOfTwo(fixture.hub, 2));
    const single = await groupsPage(accessToken, { characterId: fixture.hub, pageSize: 20 });

    expect([...summarize(first), ...summarize(second)]).toEqual(summarize(single));
  });

  it("reports the totals of the whole result on every page", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedPagedCircle(accessToken);

    const pages = [
      await groupsPage(accessToken, pageOfTwo(fixture.hub, 1)),
      await groupsPage(accessToken, pageOfTwo(fixture.hub, 2)),
    ];

    expect(
      pages.map(({ page, pagesCount, relationshipCount, totalCount }) => ({
        page,
        pagesCount,
        relationshipCount,
        totalCount,
      })),
    ).toEqual([
      { page: 1, pagesCount: 2, relationshipCount: 7, totalCount: 3 },
      { page: 2, pagesCount: 2, relationshipCount: 7, totalCount: 3 },
    ]);
  });

  it("returns the same order for a repeated query when counterpart names tie", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const [ged, ...namesakes] = await createCast(accessToken, ["Ged", "Vetch", "Vetch", "Vetch"]);
    for (const namesake of namesakes) {
      await createEdge(accessToken, { source: ged, target: namesake, type: "friend_of" });
      await createEdge(accessToken, { source: namesake, target: ged, type: "rival_of" });
    }
    const readAllPages = async (): Promise<GroupSummary[]> => [
      ...summarize(await groupsPage(accessToken, pageOfTwo(ged, 1))),
      ...summarize(await groupsPage(accessToken, pageOfTwo(ged, 2))),
    ];

    const firstRun = await readAllPages();
    const secondRun = await readAllPages();

    expect({
      counterpartIds: sorted(firstRun.map((group) => group.counterpartId)),
      secondRun,
    }).toEqual({ counterpartIds: sorted(namesakes), secondRun: firstRun });
  });
});

describe("GET /api/character-relationships/groups sorting", () => {
  type SortFixture = {
    arya: string;
    aryaFriend: string;
    aryaRival: string;
    bran: string;
    hub: string;
    tom: string;
  };

  async function seedSortCircle(token: string): Promise<SortFixture> {
    const [hub, arya, bran, tom] = await createCast(token, ["Mia", "Arya", "Bran", "Tom"]);
    const aryaFriend = await createEdge(token, { source: hub, target: arya, type: "friend_of" });
    await createEdge(token, { source: bran, target: hub, type: "friend_of" });
    await createEdge(token, { source: hub, target: tom, type: "friend_of" });
    const aryaRival = await createEdge(token, { source: arya, target: hub, type: "rival_of" });
    return { arya, aryaFriend, aryaRival, bran, hub, tom };
  }

  function orderOf(page: PaginatedCharacterRelationshipGroupsView, aryaId: string): unknown {
    return {
      aryaRelationships: relationshipIdsOf(groupOf(page, aryaId)),
      counterparts: page.items.map((group) => group.counterpart.id),
    };
  }

  it("orders groups by counterpart name and relationships by category order by default", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedSortCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.hub });

    expect(orderOf(page, fixture.arya)).toEqual({
      aryaRelationships: [fixture.aryaFriend, fixture.aryaRival],
      counterparts: [fixture.arya, fixture.bran, fixture.tom],
    });
  });

  it("reverses the group order for name_desc and keeps relationships in category order", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedSortCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.hub, sort: "name_desc" });

    expect(orderOf(page, fixture.arya)).toEqual({
      aryaRelationships: [fixture.aryaFriend, fixture.aryaRival],
      counterparts: [fixture.tom, fixture.bran, fixture.arya],
    });
  });

  it("orders groups by their newest relationship and keeps relationships in category order", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedSortCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.hub, sort: "newest" });

    expect(orderOf(page, fixture.arya)).toEqual({
      aryaRelationships: [fixture.aryaFriend, fixture.aryaRival],
      counterparts: [fixture.arya, fixture.tom, fixture.bran],
    });
  });

  it("puts a group's relationships in category order and oldest first within a category for every sort", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const [hub, rook] = await createCast(accessToken, ["Mia", "Rook"]);
    const rival = await createEdge(accessToken, { source: hub, target: rook, type: "rival_of" });
    const friend = await createEdge(accessToken, { source: rook, target: hub, type: "friend_of" });
    const ally = await createEdge(accessToken, { source: hub, target: rook, type: "ally_of" });

    const byName = await groupsPage(accessToken, { characterId: hub });
    const newest = await groupsPage(accessToken, { characterId: hub, sort: "newest" });

    expect({
      byName: relationshipIdsOf(groupOf(byName, rook)),
      newest: relationshipIdsOf(groupOf(newest, rook)),
    }).toEqual({ byName: [friend, ally, rival], newest: [friend, ally, rival] });
  });

  it("orders groups by their newest matching relationship when a filter applies", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedSortCircle(accessToken);

    const page = await groupsPage(accessToken, {
      categories: "social",
      characterId: fixture.hub,
      sort: "newest",
    });

    expect(orderOf(page, fixture.arya)).toEqual({
      aryaRelationships: [fixture.aryaFriend],
      counterparts: [fixture.tom, fixture.bran, fixture.arya],
    });
  });
});

describe("GET /api/character-relationships/groups reader context", () => {
  it("masks a type-hidden relationship inside its group and still returns the counterpart", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedHiddenMentorship(accessToken);

    const res = await groupsRequest(accessToken, {
      characterId: fixture.ged,
      contextBookId: fixture.bookId,
    });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.items).toEqual([
      {
        counterpart: { avatar: null, gender: "unknown", id: fixture.ogion, name: "Ogion" },
        relationships: [
          {
            bookSummaries: [],
            effectiveState: expect.objectContaining({
              bookId: fixture.bookId,
              description: null,
              descriptionHidden: true,
            }),
            relationship: {
              category: null,
              createdAt: expect.any(String),
              customType: null,
              directionality: null,
              id: fixture.edgeId,
              isCanonical: null,
              source: { avatar: null, gender: "unknown", id: fixture.ogion, name: "Ogion" },
              sourceLabel: null,
              target: { avatar: null, gender: "unknown", id: fixture.ged, name: "Ged" },
              targetLabel: null,
              type: null,
              typeHidden: true,
              visibleChangedAt: expect.any(String),
            },
          },
        ],
      },
    ]);
  });

  it("leaves out a relationship whose state belongs to another book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedTwoBooks(accessToken);

    const page = await groupsPage(accessToken, {
      characterId: fixture.ged,
      contextBookId: fixture.tehanuBookId,
    });

    expect({
      groups: summarize(page),
      relationshipCount: page.relationshipCount,
      totalCount: page.totalCount,
    }).toEqual({
      groups: [{ counterpartId: fixture.tenar, relationshipIds: [fixture.tenarEdge] }],
      relationshipCount: 1,
      totalCount: 1,
    });
  });

  it("returns book summaries only without a context book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedTwoBooks(accessToken);

    const global = await groupsPage(accessToken, { characterId: fixture.ged });
    const inBook = await groupsPage(accessToken, {
      characterId: fixture.ged,
      contextBookId: fixture.tehanuBookId,
    });

    const summaryBookIds = (page: PaginatedCharacterRelationshipGroupsView): string[] =>
      groupOf(page, fixture.tenar).relationships.flatMap((item) =>
        item.bookSummaries.map((summary) => summary.bookId),
      );
    expect({ global: summaryBookIds(global), inBook: summaryBookIds(inBook) }).toEqual({
      global: [fixture.tehanuBookId],
      inBook: [],
    });
  });

  it("lists a type-hidden relationship after the visible ones of its group", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, { currentPage: 60, title: "Tales from Earthsea" });
    const [ged, vetch] = await createCast(accessToken, ["Ged", "Vetch"]);
    const hiddenEdge = await createEdge(accessToken, {
      source: ged,
      states: [{ bookId, isTypeSpoiler: true }],
      target: vetch,
      type: "companion_of",
    });
    const visibleEdge = await createEdge(accessToken, {
      source: vetch,
      states: [{ bookId }],
      target: ged,
      type: "friend_of",
    });

    const page = await groupsPage(accessToken, { characterId: ged, contextBookId: bookId });

    expect(relationshipIdsOf(groupOf(page, vetch))).toEqual([visibleEdge, hiddenEdge]);
  });
});

describe("GET /api/character-relationships/groups category counts", () => {
  it("counts each matching relationship under its category and in all", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, { characterId: fixture.ged });

    expect(page.categoryCounts).toEqual(categoryCounts(4, { conflict: 2, social: 2 }));
  });

  it("ignores the category filter in the counts while the list still applies it", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, {
      categories: "conflict",
      characterId: fixture.ged,
    });

    expect({
      categoryCounts: page.categoryCounts,
      relationshipCount: page.relationshipCount,
    }).toEqual({
      categoryCounts: categoryCounts(4, { conflict: 2, social: 2 }),
      relationshipCount: 2,
    });
  });

  it("applies the other criteria to the counts", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const page = await groupsPage(accessToken, {
      characterId: fixture.ged,
      relationshipTypes: "friend_of",
    });

    expect(page.categoryCounts).toEqual(categoryCounts(2, { social: 2 }));
  });

  it("reports the counts of the whole result on every page", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedPagedCircle(accessToken);

    const first = await groupsPage(accessToken, pageOfTwo(fixture.hub, 1));
    const second = await groupsPage(accessToken, pageOfTwo(fixture.hub, 2));

    const wholeResult = categoryCounts(7, { conflict: 2, mentorship: 1, social: 4 });
    expect([first.categoryCounts, second.categoryCounts]).toEqual([wholeResult, wholeResult]);
  });

  it("counts a type-hidden relationship in all and under no category", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedHiddenMentorship(accessToken);

    const page = await groupsPage(accessToken, {
      characterId: fixture.ged,
      contextBookId: fixture.bookId,
    });

    expect(page.categoryCounts).toEqual(categoryCounts(1));
  });

  it("leaves a relationship the context book does not show out of the counts", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedTwoBooks(accessToken);

    const page = await groupsPage(accessToken, {
      characterId: fixture.ged,
      contextBookId: fixture.tehanuBookId,
    });

    expect(page.categoryCounts).toEqual(categoryCounts(1, { social: 1 }));
  });
});

describe("GET /api/character-relationships/groups bookId next to contextBookId", () => {
  const NOTHING_FOUND = {
    categoryCounts: categoryCounts(0),
    groups: [],
    relationshipCount: 0,
    totalCount: 0,
  };

  function resultOf(page: PaginatedCharacterRelationshipGroupsView): unknown {
    return {
      categoryCounts: page.categoryCounts,
      groups: summarize(page),
      relationshipCount: page.relationshipCount,
      totalCount: page.totalCount,
    };
  }

  it("keeps only the context book relationships that are also visible in the bookId book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedNarrowedBooks(accessToken);

    const page = await groupsPage(accessToken, {
      bookId: fixture.secondBookId,
      characterId: fixture.ged,
      contextBookId: fixture.scopeBookId,
    });

    expect(resultOf(page)).toEqual({
      categoryCounts: categoryCounts(1, { social: 1 }),
      groups: [{ counterpartId: fixture.tenar, relationshipIds: [fixture.sharedEdge] }],
      relationshipCount: 1,
      totalCount: 1,
    });
  });

  it("returns an empty result when no context book relationship is in the bookId book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedNarrowedBooks(accessToken);
    const unrelatedBookId = await createBook(accessToken, {
      currentPage: 100,
      title: "Tales from Earthsea",
    });

    const page = await groupsPage(accessToken, {
      bookId: unrelatedBookId,
      characterId: fixture.ged,
      contextBookId: fixture.scopeBookId,
    });

    expect(resultOf(page)).toEqual(NOTHING_FOUND);
  });

  it("does not match a relationship hidden as a spoiler in the bookId book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedNarrowedBooks(accessToken, {
      secondState: { hideRelationshipAsSpoiler: true },
    });

    const page = await groupsPage(accessToken, {
      bookId: fixture.secondBookId,
      characterId: fixture.ged,
      contextBookId: fixture.scopeBookId,
    });

    expect(resultOf(page)).toEqual(NOTHING_FOUND);
  });

  it("judges the bookId book by its saved progress, not by the explicit reading position", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedNarrowedBooks(accessToken, {
      secondBookPage: 10,
      secondState: { introducedPage: 50 },
    });

    const page = await groupsPage(accessToken, {
      bookId: fixture.secondBookId,
      characterId: fixture.ged,
      contextBookId: fixture.scopeBookId,
      contextPage: 400,
    });

    expect(resultOf(page)).toEqual(NOTHING_FOUND);
  });

  it("changes nothing when bookId is the context book itself", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedNarrowedBooks(accessToken);
    const scope = { characterId: fixture.ged, contextBookId: fixture.scopeBookId };

    const page = await groupsPage(accessToken, { ...scope, bookId: fixture.scopeBookId });

    expect(page.relationshipCount).toBe(2);
    expect(page).toEqual(await groupsPage(accessToken, scope));
  });
});

describe("GET /api/character-relationships/groups validation and ownership", () => {
  it("returns 400 when characterId is missing", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await groupsRequest(accessToken, {});

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(includesErrorOn("characterId"));
  });

  it("returns 404 for another user's character", async () => {
    const owner = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(owner.accessToken);
    const intruder = await context.registerVerifyAndLogin();

    const res = await groupsRequest(intruder.accessToken, { characterId: fixture.ged });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body.code).toBe(CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound);
  });
});

describe("GET /api/character-relationships next to the grouped endpoint", () => {
  it("still returns the flat character list with one item per relationship", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const fixture = await seedCircle(accessToken);

    const res = await authed("get", PATHS.relationships, accessToken).query({
      scope: "character",
      scopeId: fixture.ged,
    });
    const page = PaginatedCharacterRelationshipListViewSchema.parse(res.body);

    expect({
      ids: sorted(page.items.map((item) => item.relationship.id)),
      totalCount: page.totalCount,
    }).toEqual({
      ids: sorted([
        fixture.cobEnemy,
        fixture.jasperFriend,
        fixture.jasperRival,
        fixture.vetchFriend,
      ]),
      totalCount: 4,
    });
  });
});
