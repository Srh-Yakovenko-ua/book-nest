import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../characters.module.js";

const MISSING_ID = "99999999-9999-4999-8999-999999999999";

const READING_STATES = {
  finished: { readingStatus: "finished" },
  notStarted: { readingStatus: "not_started" },
  pausedAt30: { readingProgress: { currentPage: 30 }, readingStatus: "paused" },
  readingAt70: { readingProgress: { currentPage: 70 }, readingStatus: "reading" },
} as const;

type ReadingState = (typeof READING_STATES)[keyof typeof READING_STATES];

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, CharactersModule]);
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

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

const bookProfile = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  importance: "supporting",
  ...overrides,
});

async function addSeriesBook(
  token: string,
  seriesId: string,
  partNumber: number,
  title: string,
  state: ReadingState = READING_STATES.finished,
): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    bookType: "series_part",
    ownershipStatus: "owned",
    partNumber,
    seriesId,
    title,
    ...state,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createBook(token: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    title: "Foundation",
    ...READING_STATES.finished,
    ...overrides,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createInBook(
  token: string,
  bookId: string,
  character: Record<string, unknown>,
  profile: Record<string, unknown> = {},
): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: bookProfile(profile),
    character,
    mode: "new",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createSeriesFirstBook(
  token: string,
  seriesName: string,
  state: ReadingState = READING_STATES.finished,
): Promise<{ bookId: string; seriesId: string }> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    bookType: "series_part",
    newSeries: { name: seriesName },
    ownershipStatus: "owned",
    partNumber: 1,
    title: "Dune",
    ...state,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return { bookId: res.body.id, seriesId: res.body.series.id };
}

async function defaultReadingContext(token: string, seriesId: string): Promise<unknown> {
  const res = await authed("get", `/api/series/${seriesId}/reading-context/default`, token);
  expect(res.status).toBe(HttpStatus.OK);
  return res.body;
}

async function linkExisting(
  token: string,
  bookId: string,
  characterId: string,
  profile: Record<string, unknown> = {},
): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: bookProfile(profile),
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

async function seedSeriesParts(
  token: string,
  [firstState, ...laterStates]: readonly [ReadingState, ...ReadingState[]],
): Promise<{ bookIds: string[]; seriesId: string }> {
  const { bookId, seriesId } = await createSeriesFirstBook(token, "Dune Saga", firstState);
  const bookIds = [bookId];
  for (const [index, state] of laterStates.entries()) {
    bookIds.push(await addSeriesBook(token, seriesId, index + 2, `Dune part ${index + 2}`, state));
  }
  return { bookIds, seriesId };
}

describe("character details reading-mode masking", () => {
  it("masks spoiler appearance values in the global profile with no reading context", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      {
        displayName: "Muad'Dib",
        displayNameIsSpoiler: true,
        status: "dead",
        statusIsSpoiler: true,
      },
    );

    const res = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.appearances[0].displayName).toBeNull();
    expect(res.body.appearances[0].status).toBeNull();
    expect(res.body.appearances[0].hiddenFields).toEqual(["displayName", "status"]);
  });

  it("keeps appearance values masked in the global profile even for the revealed fields", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      {
        displayName: "Muad'Dib",
        displayNameIsSpoiler: true,
        status: "dead",
        statusIsSpoiler: true,
      },
    );

    const res = await authed(
      "get",
      `/api/characters/${characterId}?revealFieldIds=displayName&revealFieldIds=status`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.appearances[0].displayName).toBeNull();
    expect(res.body.appearances[0].status).toBeNull();
    expect(res.body.appearances[0].hiddenFields).toEqual(["displayName", "status"]);
    expect(JSON.stringify(res.body)).not.toContain("Muad'Dib");
  });

  it("masks appearances beyond the context book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: firstBook, seriesId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const secondBook = await addSeriesBook(accessToken, seriesId, 2, "Dune Messiah");
    const characterId = await createInBook(accessToken, firstBook, { name: "Paul Atreides" });
    await linkExisting(accessToken, secondBook, characterId);

    const full = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(full.body.appearances).toHaveLength(2);

    const masked = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${firstBook}`,
      accessToken,
    );
    expect(masked.status).toBe(HttpStatus.OK);
    expect(masked.body.appearances).toHaveLength(1);
    expect(masked.body.appearances[0].bookId).toBe(firstBook);
  });

  it("redacts spoiler field values and reports hiddenFields only for flagged fields that hold a value", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      {
        description: "Becomes the Emperor",
        descriptionIsSpoiler: true,
        displayName: "Muad'Dib",
        displayNameIsSpoiler: true,
        portraitIsSpoiler: true,
        status: "dead",
        statusIsSpoiler: true,
      },
    );

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${bookId}`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    const entry = res.body.appearances[0];
    expect(entry.displayName).toBeNull();
    expect(entry.description).toBeNull();
    expect(entry.status).toBeNull();
    expect(entry.portrait).toBeNull();
    expect(entry.hiddenFields).toEqual(["description", "displayName", "status"]);
    expect(res.body.hiddenFields).toEqual(["description", "displayName", "status"]);
    expect(JSON.stringify(res.body)).not.toContain("Muad'Dib");
    expect(JSON.stringify(res.body)).not.toContain("Becomes the Emperor");
    expect(JSON.stringify(res.body)).not.toContain("dead");
  });

  it("reveals only the named fields without opening future appearances", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: firstBook, seriesId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const secondBook = await addSeriesBook(accessToken, seriesId, 2, "Dune Messiah");
    const characterId = await createInBook(
      accessToken,
      firstBook,
      { name: "Paul Atreides" },
      {
        displayName: "Usul",
        displayNameIsSpoiler: true,
        status: "dead",
        statusIsSpoiler: true,
      },
    );
    await linkExisting(accessToken, secondBook, characterId);

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${firstBook}&revealFieldIds=displayName`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.appearances).toHaveLength(1);
    const entry = res.body.appearances[0];
    expect(entry.displayName).toBe("Usul");
    expect(entry.status).toBeNull();
    expect(entry.hiddenFields).toEqual(["status"]);
    expect(res.body.hiddenFields).toEqual(["status"]);
  });

  it("redacts a spoiler-flagged unreliable narrator to null in reading mode", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      { isPovCharacter: true, isUnreliableNarrator: true, isUnreliableNarratorSpoiler: true },
    );

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${bookId}`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    const entry = res.body.appearances[0];
    expect(entry.isPovCharacter).toBe(true);
    expect(entry.isUnreliableNarrator).toBeNull();
    expect(entry.hiddenFields).toEqual(["unreliableNarrator"]);
    expect(res.body.hiddenFields).toEqual(["unreliableNarrator"]);
  });

  it("reveals a spoiler-flagged unreliable narrator named in revealFieldIds", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      { isPovCharacter: true, isUnreliableNarrator: true, isUnreliableNarratorSpoiler: true },
    );

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${bookId}&revealFieldIds=unreliableNarrator`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    const entry = res.body.appearances[0];
    expect(entry.isUnreliableNarrator).toBe(true);
    expect(entry.hiddenFields).toEqual([]);
  });

  it("returns 404 when the character only appears beyond the reading context", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId: firstBook, seriesId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const secondBook = await addSeriesBook(accessToken, seriesId, 2, "Dune Messiah");
    const characterId = await createInBook(accessToken, secondBook, { name: "Alia" });

    const masked = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${firstBook}`,
      accessToken,
    );
    expect(masked.status).toBe(HttpStatus.NOT_FOUND);
    expect(masked.body.code).toBe("character_not_found");
  });

  it("returns the details of a character first met late in the context book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      { name: "The Traitor" },
      { firstAppearancePage: 480 },
    );

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${bookId}`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.name).toBe("The Traitor");
  });

  it("returns 404 for a context book that is not owned", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(accessToken, bookId, { name: "Paul Atreides" });

    const masked = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${MISSING_ID}`,
      accessToken,
    );
    expect(masked.status).toBe(HttpStatus.NOT_FOUND);
    expect(masked.body.code).toBe("character_book_not_found");
  });

  it("masks appearances to a standalone context book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const standalone = await createBook(accessToken, { title: "Foundation" });
    const seriesBook = (await createSeriesFirstBook(accessToken, "Dune Saga")).bookId;
    const characterId = await createInBook(accessToken, standalone, { name: "Hari Seldon" });
    await linkExisting(accessToken, seriesBook, characterId);

    const masked = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${standalone}`,
      accessToken,
    );
    expect(masked.status).toBe(HttpStatus.OK);
    expect(masked.body.appearances).toHaveLength(1);
    expect(masked.body.appearances[0].bookId).toBe(standalone);
  });

  it("rejects an unknown reveal field id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(accessToken, bookId, { name: "Paul Atreides" });

    const res = await authed(
      "get",
      `/api/characters/${characterId}?contextBookId=${bookId}&revealFieldIds=notAField`,
      accessToken,
    );
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });
});

describe("series default reading context", () => {
  it("anchors on the only book in progress past a finished part", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, seriesId } = await seedSeriesParts(accessToken, [
      READING_STATES.finished,
      READING_STATES.readingAt70,
      READING_STATES.notStarted,
    ]);

    expect(await defaultReadingContext(accessToken, seriesId)).toEqual({
      contextBookId: bookIds[1],
      partNumber: 2,
      source: "current_book",
    });
  });

  it("resolves the last finished book with the greatest part number", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, seriesId } = await seedSeriesParts(accessToken, [
      READING_STATES.finished,
      READING_STATES.finished,
      READING_STATES.notStarted,
    ]);

    expect(await defaultReadingContext(accessToken, seriesId)).toEqual({
      contextBookId: bookIds[1],
      partNumber: 2,
      source: "last_finished_book",
    });
  });

  it("resolves a finished later part even when the earlier parts are unread", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, seriesId } = await seedSeriesParts(accessToken, [
      READING_STATES.notStarted,
      READING_STATES.notStarted,
      READING_STATES.finished,
    ]);

    expect(await defaultReadingContext(accessToken, seriesId)).toEqual({
      contextBookId: bookIds[2],
      partNumber: 3,
      source: "last_finished_book",
    });
  });

  it("leaves the choice to the reader when two books are in progress", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { seriesId } = await seedSeriesParts(accessToken, [
      READING_STATES.readingAt70,
      READING_STATES.pausedAt30,
    ]);

    expect(await defaultReadingContext(accessToken, seriesId)).toEqual({
      contextBookId: null,
      partNumber: null,
      source: "ambiguous",
    });
  });

  it("picks no book when nothing in the series is started", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { seriesId } = await seedSeriesParts(accessToken, [
      READING_STATES.notStarted,
      READING_STATES.notStarted,
    ]);

    expect(await defaultReadingContext(accessToken, seriesId)).toEqual({
      contextBookId: null,
      partNumber: null,
      source: "none",
    });
  });

  it("returns 404 for a foreign or missing series", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const { seriesId } = await createSeriesFirstBook(owner.accessToken, "Dune Saga");

    const foreign = await authed(
      "get",
      `/api/series/${seriesId}/reading-context/default`,
      intruder.accessToken,
    );
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);

    const missing = await authed(
      "get",
      `/api/series/${MISSING_ID}/reading-context/default`,
      owner.accessToken,
    );
    expect(missing.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("reveal isolation between book appearances", () => {
  type BookScopedReveal = {
    field: "appearanceNotes" | "description" | "displayName" | "personalImpression";
    values: { contextBook: string; earlierBook: string };
  };

  const BOOK_SCOPED_REVEALS: BookScopedReveal[] = [
    {
      field: "appearanceNotes",
      values: { contextBook: "Blue-within-blue eyes", earlierBook: "Grey Atreides eyes" },
    },
    {
      field: "description",
      values: { contextBook: "Walks into the desert blind", earlierBook: "Leads the Fremen" },
    },
    {
      field: "displayName",
      values: { contextBook: "The Preacher", earlierBook: "Usul" },
    },
    {
      field: "personalImpression",
      values: { contextBook: "A tragic tyrant", earlierBook: "A brave heir" },
    },
  ];

  async function seedTwoAppearances(
    token: string,
    { field, values }: BookScopedReveal,
  ): Promise<{ characterId: string; contextBook: string; earlierBook: string }> {
    const { bookId: earlierBook, seriesId } = await createSeriesFirstBook(token, "Dune Saga");
    const contextBook = await addSeriesBook(token, seriesId, 2, "Dune Messiah");
    const characterId = await createInBook(
      token,
      earlierBook,
      { name: "Paul Atreides" },
      { [`${field}IsSpoiler`]: true, [field]: values.earlierBook },
    );
    await linkExisting(token, contextBook, characterId, {
      [`${field}IsSpoiler`]: true,
      [field]: values.contextBook,
    });
    return { characterId, contextBook, earlierBook };
  }

  function appearanceIn(
    body: { appearances: { bookId: string }[] },
    bookId: string,
  ): Record<string, unknown> {
    const appearance = body.appearances.find((entry) => entry.bookId === bookId);
    expect(appearance).toBeDefined();
    return { ...appearance };
  }

  it.each(BOOK_SCOPED_REVEALS)(
    "reveals $field only in the context book appearance",
    async (reveal) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const seed = await seedTwoAppearances(accessToken, reveal);

      const res = await authed(
        "get",
        `/api/characters/${seed.characterId}?contextBookId=${seed.contextBook}&revealFieldIds=${reveal.field}`,
        accessToken,
      );

      expect(res.status).toBe(HttpStatus.OK);
      expect(appearanceIn(res.body, seed.contextBook)).toMatchObject({
        hiddenFields: [],
        [reveal.field]: reveal.values.contextBook,
      });
      expect(appearanceIn(res.body, seed.earlierBook)).toMatchObject({
        hiddenFields: [reveal.field],
        [reveal.field]: null,
      });
      expect(res.body.hiddenFields).toEqual([reveal.field]);
      expect(JSON.stringify(res.body)).not.toContain(reveal.values.earlierBook);
    },
  );

  it.each(BOOK_SCOPED_REVEALS)(
    "reveals $field in no appearance of the global profile",
    async (reveal) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const seed = await seedTwoAppearances(accessToken, reveal);

      const res = await authed(
        "get",
        `/api/characters/${seed.characterId}?revealFieldIds=${reveal.field}`,
        accessToken,
      );

      expect(res.status).toBe(HttpStatus.OK);
      for (const bookId of [seed.contextBook, seed.earlierBook]) {
        expect(appearanceIn(res.body, bookId)).toMatchObject({
          hiddenFields: [reveal.field],
          [reveal.field]: null,
        });
      }
      expect(JSON.stringify(res.body)).not.toContain(reveal.values.contextBook);
      expect(JSON.stringify(res.body)).not.toContain(reveal.values.earlierBook);
    },
  );

  it("keeps revealing spoiler global aliases and forms in the global profile", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId } = await createSeriesFirstBook(accessToken, "Dune Saga");
    const characterId = await createInBook(
      accessToken,
      bookId,
      {
        aliases: [{ isSpoiler: true, name: "Mahdi of the Fremen", type: "title" }],
        name: "Paul Atreides",
      },
      { description: "Leads the Fremen", descriptionIsSpoiler: true },
    );
    const form = await authed("post", `/api/characters/${characterId}/forms`, accessToken).send({
      isSpoiler: true,
      name: "Kwisatz Haderach",
    });
    expect(form.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "get",
      `/api/characters/${characterId}?revealFieldIds=globalAliases&revealFieldIds=forms&revealFieldIds=description`,
      accessToken,
    );

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.aliases.map((alias: { name: string }) => alias.name)).toEqual([
      "Mahdi of the Fremen",
    ]);
    expect(res.body.forms.map((entry: { name: string }) => entry.name)).toEqual([
      "Kwisatz Haderach",
    ]);
    expect(res.body.appearances[0]).toMatchObject({
      description: null,
      hiddenFields: ["description"],
    });
    expect(res.body.hiddenFields).toEqual(["description"]);
  });
});
