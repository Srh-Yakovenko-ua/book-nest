import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../characters.module.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MISSING_ID = "99999999-9999-4999-8999-999999999999";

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
  method: "delete" | "get" | "patch" | "post" | "put",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "George R. R. Martin" }],
    ownershipStatus: "owned",
    title: "A Game of Thrones",
    ...overrides,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCharacter(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/characters", token).send({ character: { name } });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createRelationship(
  token: string,
  body: Record<string, unknown>,
): Promise<request.Response> {
  return authed("post", "/api/character-relationships", token).send(body);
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

describe("character relationship CRUD", () => {
  it("creates a directed relationship and reads it back as safe reader details", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const mentor = await createCharacter(accessToken, "Dumbledore");
    const student = await createCharacter(accessToken, "Harry");

    const created = await createRelationship(accessToken, {
      category: "mentorship",
      directionality: "directed",
      sourceCharacterId: mentor,
      sourceLabel: "mentor",
      targetCharacterId: student,
      targetLabel: "student",
      type: "mentor_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    expect(created.body.id).toMatch(UUID);
    expect(created.body).toMatchObject({
      category: "mentorship",
      directionality: "directed",
      sourceCharacterId: mentor,
      targetCharacterId: student,
      type: "mentor_of",
      typeHidden: false,
    });
    expect(created.body).not.toHaveProperty("diagnostics");

    const read = await authed(
      "get",
      `/api/character-relationships/${created.body.id}`,
      accessToken,
    );
    expect(read.status).toBe(HttpStatus.OK);
    expect(read.body).toEqual({
      effectiveState: null,
      history: [],
      relationship: expect.objectContaining({
        category: "mentorship",
        directionality: "directed",
        id: created.body.id,
        source: { avatar: null, gender: "unknown", id: mentor, name: "Dumbledore" },
        sourceLabel: "mentor",
        target: { avatar: null, gender: "unknown", id: student, name: "Harry" },
        targetLabel: "student",
        type: "mentor_of",
        typeHidden: false,
      }),
    });
  });

  it("returns the full authoring DTO from the edit read", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "family",
      directionality: "directed",
      initialBookStates: [
        {
          bookId,
          description: "a hidden lineage",
          hideRelationshipAsSpoiler: true,
          isDescriptionSpoiler: true,
          isTypeSpoiler: true,
          status: "active",
        },
      ],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "biological_parent_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);

    const edit = await authed(
      "get",
      `/api/character-relationships/${created.body.id}/edit`,
      accessToken,
    );

    expect(edit.status).toBe(HttpStatus.OK);
    expect(edit.body).toMatchObject({
      category: "family",
      directionality: "directed",
      id: created.body.id,
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "biological_parent_of",
    });
    expect(edit.body.bookStates).toEqual([
      expect.objectContaining({
        bookId,
        description: "a hidden lineage",
        hideRelationshipAsSpoiler: true,
        isDescriptionSpoiler: true,
        isTypeSpoiler: true,
      }),
    ]);
  });

  it("stores a symmetric relationship in canonical endpoint order", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");

    const created = await createRelationship(accessToken, {
      category: "family",
      directionality: "symmetric",
      sourceCharacterId: bob,
      targetCharacterId: alice,
      type: "spouse_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    expect([created.body.sourceCharacterId, created.body.targetCharacterId]).toEqual(
      expect.arrayContaining([alice, bob]),
    );
    expect(created.body.sourceCharacterId <= created.body.targetCharacterId).toBe(true);
  });

  it("rejects a symmetric duplicate created in either endpoint order", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const base = { category: "family", directionality: "symmetric", type: "spouse_of" };

    const first = await createRelationship(accessToken, {
      ...base,
      sourceCharacterId: alice,
      targetCharacterId: bob,
    });
    expect(first.status).toBe(HttpStatus.CREATED);

    const sameOrder = await createRelationship(accessToken, {
      ...base,
      sourceCharacterId: alice,
      targetCharacterId: bob,
    });
    expect(sameOrder.status).toBe(HttpStatus.CONFLICT);
    expect(sameOrder.body.code).toBe("relationship_duplicate");

    const reversedOrder = await createRelationship(accessToken, {
      ...base,
      sourceCharacterId: bob,
      targetCharacterId: alice,
    });
    expect(reversedOrder.status).toBe(HttpStatus.CONFLICT);
    expect(reversedOrder.body.code).toBe("relationship_duplicate");
  });

  it("allows several relationship types between the same pair", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");

    const spouse = await createRelationship(accessToken, {
      category: "family",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "spouse_of",
    });
    expect(spouse.status).toBe(HttpStatus.CREATED);

    const enemy = await createRelationship(accessToken, {
      category: "conflict",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "enemy_of",
    });
    expect(enemy.status).toBe(HttpStatus.CREATED);
  });

  it("rejects a self relationship", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");

    const res = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: alice,
      type: "friend_of",
    });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.code).toBe("relationship_self_reference");
  });

  it("rejects a directionality that mismatches the catalog", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");

    const res = await createRelationship(accessToken, {
      category: "family",
      directionality: "directed",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "spouse_of",
    });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.code).toBe("relationship_direction_mismatch");
  });

  it("updates the semantic edge without wiping book states", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);

    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [{ bookId, description: "close allies", status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    expect(created.body.bookStates).toHaveLength(1);

    const patched = await authed(
      "patch",
      `/api/character-relationships/${created.body.id}`,
      accessToken,
    ).send({ category: "conflict", type: "enemy_of" });
    expect(patched.status).toBe(HttpStatus.OK);
    expect(patched.body.type).toBe("enemy_of");
    expect(patched.body.category).toBe("conflict");
    expect(patched.body.bookStates).toHaveLength(1);
    expect(patched.body.bookStates[0].description).toBe("close allies");
  });

  it("rejects a patch to a type that already exists between the same pair", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const shared = {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
    };

    const friend = await createRelationship(accessToken, { ...shared, type: "friend_of" });
    expect(friend.status).toBe(HttpStatus.CREATED);
    const ally = await createRelationship(accessToken, { ...shared, type: "ally_of" });
    expect(ally.status).toBe(HttpStatus.CREATED);

    const collided = await authed(
      "patch",
      `/api/character-relationships/${ally.body.id}`,
      accessToken,
    ).send({ type: "friend_of" });
    expect(collided.status).toBe(HttpStatus.CONFLICT);
    expect(collided.body.code).toBe("relationship_duplicate");
  });

  it("re-canonicalizes endpoints when a directed edge becomes symmetric", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const first = await createCharacter(accessToken, "First");
    const second = await createCharacter(accessToken, "Second");
    const greater = first > second ? first : second;
    const smaller = first > second ? second : first;

    const directed = await createRelationship(accessToken, {
      category: "mentorship",
      directionality: "directed",
      sourceCharacterId: greater,
      targetCharacterId: smaller,
      type: "mentor_of",
    });
    expect(directed.status).toBe(HttpStatus.CREATED);

    const patched = await authed(
      "patch",
      `/api/character-relationships/${directed.body.id}`,
      accessToken,
    ).send({ category: "social", type: "friend_of" });
    expect(patched.status).toBe(HttpStatus.OK);
    expect(patched.body.directionality).toBe("symmetric");
    expect(patched.body.sourceCharacterId <= patched.body.targetCharacterId).toBe(true);

    const mirror = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: smaller,
      targetCharacterId: greater,
      type: "friend_of",
    });
    expect(mirror.status).toBe(HttpStatus.CONFLICT);
    expect(mirror.body.code).toBe("relationship_duplicate");
  });

  it("deletes a relationship and reports the removed book state count", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [{ bookId, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });

    const removed = await authed(
      "delete",
      `/api/character-relationships/${created.body.id}`,
      accessToken,
    );
    expect(removed.status).toBe(HttpStatus.OK);
    expect(removed.body).toEqual({ bookStateCount: 1, id: created.body.id });

    const read = await authed(
      "get",
      `/api/character-relationships/${created.body.id}`,
      accessToken,
    );
    expect(read.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("character relationship per-book state", () => {
  it("upserts and deletes a per-book state", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });
    const relationshipId = created.body.id;

    const upsert = await authed(
      "put",
      `/api/character-relationships/${relationshipId}/books/${bookId}`,
      accessToken,
    ).send({ description: "on speaking terms", status: "active" });
    expect(upsert.status).toBe(HttpStatus.OK);
    expect(upsert.body.bookStates).toHaveLength(1);
    expect(upsert.body.bookStates[0]).toMatchObject({
      description: "on speaking terms",
      status: "active",
    });

    const replace = await authed(
      "put",
      `/api/character-relationships/${relationshipId}/books/${bookId}`,
      accessToken,
    ).send({ description: "estranged", status: "ended" });
    expect(replace.status).toBe(HttpStatus.OK);
    expect(replace.body.bookStates).toHaveLength(1);
    expect(replace.body.bookStates[0].status).toBe("ended");

    const removed = await authed(
      "delete",
      `/api/character-relationships/${relationshipId}/books/${bookId}`,
      accessToken,
    );
    expect(removed.status).toBe(HttpStatus.NO_CONTENT);

    const removeAgain = await authed(
      "delete",
      `/api/character-relationships/${relationshipId}/books/${bookId}`,
      accessToken,
    );
    expect(removeAgain.status).toBe(HttpStatus.NOT_FOUND);
    expect(removeAgain.body.code).toBe("relationship_book_state_not_found");
  });
});

describe("character relationship writes reject the retired intensity field", () => {
  it("rejects a create body whose initial book state still carries intensity", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);

    const res = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [{ bookId, intensity: "high", status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "initialBookStates.0",
          message: expect.stringContaining("intensity"),
        }),
      ]),
    );
  });

  it("rejects a book-state upsert body that still carries intensity", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "put",
      `/api/character-relationships/${created.body.id}/books/${bookId}`,
      accessToken,
    ).send({ description: "on speaking terms", intensity: "medium", status: "active" });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining("intensity") }),
      ]),
    );
  });
});

describe("character relationship pair rules", () => {
  function familyEdge(
    type: string,
    sourceCharacterId: string,
    targetCharacterId: string,
  ): Record<string, unknown> {
    return {
      category: "family",
      directionality: "directed",
      sourceCharacterId,
      targetCharacterId,
      type,
    };
  }

  it("refuses a direct mutual biological parent pair as a rule conflict", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const aliceParentOfBob = await createRelationship(
      accessToken,
      familyEdge("biological_parent_of", alice, bob),
    );
    expect(aliceParentOfBob.status).toBe(HttpStatus.CREATED);

    const contradiction = await createRelationship(
      accessToken,
      familyEdge("biological_parent_of", bob, alice),
    );

    expect(contradiction.status).toBe(HttpStatus.CONFLICT);
    expect(contradiction.body.code).toBe("relationship_rule_conflict");
    expect(contradiction.body.details).toEqual({
      findings: [
        {
          relationshipId: aliceParentOfBob.body.id,
          rule: "mutual_biological_parent",
          severity: "block",
        },
      ],
    });
  });

  it("asks to confirm a deeper biological cycle and creates it once confirmed", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const carol = await createCharacter(accessToken, "Carol");
    const aliceParentOfBob = await createRelationship(
      accessToken,
      familyEdge("biological_parent_of", alice, bob),
    );
    expect(aliceParentOfBob.status).toBe(HttpStatus.CREATED);
    const bobParentOfCarol = await createRelationship(
      accessToken,
      familyEdge("biological_parent_of", bob, carol),
    );
    expect(bobParentOfCarol.status).toBe(HttpStatus.CREATED);

    const unconfirmed = await createRelationship(
      accessToken,
      familyEdge("biological_parent_of", carol, alice),
    );
    expect(unconfirmed.status).toBe(HttpStatus.CONFLICT);
    expect(unconfirmed.body.code).toBe("relationship_rule_warning");
    expect(unconfirmed.body.details).toEqual({
      findings: [{ relationshipId: null, rule: "lineage_cycle", severity: "warning" }],
    });

    const confirmed = await createRelationship(accessToken, {
      ...familyEdge("biological_parent_of", carol, alice),
      confirmWarnings: true,
    });
    expect(confirmed.status).toBe(HttpStatus.CREATED);
    expect(confirmed.body.type).toBe("biological_parent_of");
  });

  it("rejects a create body that still carries the retired allowFamilyCycle field", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");

    const res = await createRelationship(accessToken, {
      ...familyEdge("biological_parent_of", alice, bob),
      allowFamilyCycle: true,
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining("allowFamilyCycle") }),
      ]),
    );
  });

  it("refuses a type change into a warned combination with a rule warning", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const bobAdoptsAlice = await createRelationship(
      accessToken,
      familyEdge("adoptive_parent_of", bob, alice),
    );
    expect(bobAdoptsAlice.status).toBe(HttpStatus.CREATED);
    const mentorship = await createRelationship(accessToken, {
      category: "mentorship",
      directionality: "directed",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "mentor_of",
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "patch",
      `/api/character-relationships/${mentorship.body.id}`,
      accessToken,
    ).send({ category: "family", type: "adoptive_parent_of" });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("relationship_rule_warning");
    expect(res.body.details).toEqual({
      findings: [
        { relationshipId: bobAdoptsAlice.body.id, rule: "mutual_parenthood", severity: "warning" },
      ],
    });
  });

  it("saves a book state on a stored relationship that already breaks a rule", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const bobAdoptsAlice = await createRelationship(
      accessToken,
      familyEdge("adoptive_parent_of", bob, alice),
    );
    expect(bobAdoptsAlice.status).toBe(HttpStatus.CREATED);
    const aliceAdoptsBob = await createRelationship(accessToken, {
      ...familyEdge("adoptive_parent_of", alice, bob),
      confirmWarnings: true,
    });
    expect(aliceAdoptsBob.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "put",
      `/api/character-relationships/${aliceAdoptsBob.body.id}/books/${bookId}`,
      accessToken,
    ).send({ description: "adopted each other in different centuries", status: "active" });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.bookStates[0]).toMatchObject({
      description: "adopted each other in different centuries",
      status: "active",
    });
  });

  it("saves a label edit on a stored relationship that already breaks a rule", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const bobAdoptsAlice = await createRelationship(
      accessToken,
      familyEdge("adoptive_parent_of", bob, alice),
    );
    expect(bobAdoptsAlice.status).toBe(HttpStatus.CREATED);
    const aliceAdoptsBob = await createRelationship(accessToken, {
      ...familyEdge("adoptive_parent_of", alice, bob),
      confirmWarnings: true,
    });
    expect(aliceAdoptsBob.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "patch",
      `/api/character-relationships/${aliceAdoptsBob.body.id}`,
      accessToken,
    ).send({ sourceLabel: "Foster mother" });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.sourceLabel).toBe("Foster mother");
  });
});

describe("character relationship ownership (IDOR)", () => {
  it("returns 404 for foreign relationships, characters and books", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const alice = await createCharacter(owner.accessToken, "Alice");
    const bob = await createCharacter(owner.accessToken, "Bob");
    const created = await createRelationship(owner.accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });
    const relationshipId = created.body.id;

    const foreignGet = await authed(
      "get",
      `/api/character-relationships/${relationshipId}`,
      intruder.accessToken,
    );
    expect(foreignGet.status).toBe(HttpStatus.NOT_FOUND);

    const foreignPatch = await authed(
      "patch",
      `/api/character-relationships/${relationshipId}`,
      intruder.accessToken,
    ).send({ isCanonical: true });
    expect(foreignPatch.status).toBe(HttpStatus.NOT_FOUND);

    const foreignDelete = await authed(
      "delete",
      `/api/character-relationships/${relationshipId}`,
      intruder.accessToken,
    );
    expect(foreignDelete.status).toBe(HttpStatus.NOT_FOUND);

    const foreignCharacter = await createCharacter(intruder.accessToken, "Mallory");
    const foreignEndpoint = await createRelationship(owner.accessToken, {
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: alice,
      targetCharacterId: foreignCharacter,
      type: "friend_of",
    });
    expect(foreignEndpoint.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreignEndpoint.body.code).toBe("relationship_character_not_found");

    const foreignBookState = await createRelationship(owner.accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [{ bookId: MISSING_ID, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "ally_of",
    });
    expect(foreignBookState.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreignBookState.body.code).toBe("relationship_book_not_found");
  });
});

describe("character relationship spoiler masking", () => {
  it("omits a relationship whose book state hides it", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    await createRelationship(accessToken, {
      category: "family",
      directionality: "directed",
      initialBookStates: [{ bookId, hideRelationshipAsSpoiler: true, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "biological_parent_of",
    });

    const list = await authed("get", `/api/books/${bookId}/character-relationships`, accessToken);
    expect(list.status).toBe(HttpStatus.OK);
    expect(list.body).toEqual([]);
  });

  it("omits a relationship introduced after the reader position, reveals it once reached, and keeps it hidden without a known position", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [{ bookId, introducedPage: 200, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });

    const before = await authed(
      "get",
      `/api/books/${bookId}/character-relationships?contextPage=3`,
      accessToken,
    );
    expect(before.status).toBe(HttpStatus.OK);
    expect(before.body).toEqual([]);

    const after = await authed(
      "get",
      `/api/books/${bookId}/character-relationships?contextPage=250`,
      accessToken,
    );
    expect(after.status).toBe(HttpStatus.OK);
    expect(after.body).toHaveLength(1);

    const bookLevel = await authed(
      "get",
      `/api/books/${bookId}/character-relationships`,
      accessToken,
    );
    expect(bookLevel.status).toBe(HttpStatus.OK);
    expect(bookLevel.body).toEqual([]);
  });

  it("locks the type when the book state marks the type a spoiler", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    await createRelationship(accessToken, {
      category: "family",
      directionality: "directed",
      initialBookStates: [{ bookId, isTypeSpoiler: true, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "biological_parent_of",
    });

    const list = await authed("get", `/api/books/${bookId}/character-relationships`, accessToken);
    expect(list.status).toBe(HttpStatus.OK);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].relationship).toMatchObject({
      category: null,
      directionality: null,
      isCanonical: null,
      type: null,
      typeHidden: true,
    });
    expect(JSON.stringify(list.body)).not.toContain("biological_parent_of");
  });

  it("replaces a spoiler description with a generic placeholder", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [
        {
          bookId,
          description: "they are secretly the same person",
          isDescriptionSpoiler: true,
          status: "active",
        },
      ],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });

    const list = await authed(
      "get",
      `/api/books/${bookId}/character-relationships?includeHistory=true`,
      accessToken,
    );
    expect(list.status).toBe(HttpStatus.OK);
    expect(list.body[0].effectiveState).toMatchObject({
      description: null,
      descriptionHidden: true,
    });
    expect(JSON.stringify(list.body)).not.toContain("secretly the same person");
  });

  it("returns the effective series state as of the context book, never a later one", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const firstBook = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: "George R. R. Martin" }],
      bookType: "series_part",
      newSeries: { name: "A Song of Ice and Fire" },
      ownershipStatus: "owned",
      partNumber: 1,
      title: "A Game of Thrones",
    });
    expect(firstBook.status).toBe(HttpStatus.CREATED);
    const seriesId = firstBook.body.series.id;
    const firstBookId = firstBook.body.id;

    const secondBook = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: "George R. R. Martin" }],
      bookType: "series_part",
      ownershipStatus: "owned",
      partNumber: 2,
      seriesId,
      title: "A Clash of Kings",
    });
    expect(secondBook.status).toBe(HttpStatus.CREATED);
    const secondBookId = secondBook.body.id;

    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, firstBookId, [alice, bob]);
    await linkToBook(accessToken, secondBookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "symmetric",
      initialBookStates: [
        { bookId: firstBookId, description: "allies", status: "active" },
        { bookId: secondBookId, description: "enemies", status: "ended" },
      ],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "friend_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);

    const asFirst = await authed(
      "get",
      `/api/series/${seriesId}/character-relationships?contextBookId=${firstBookId}`,
      accessToken,
    );
    expect(asFirst.status).toBe(HttpStatus.OK);
    expect(asFirst.body).toHaveLength(1);
    expect(asFirst.body[0].effectiveState).toMatchObject({
      description: "allies",
      status: "active",
    });
    expect(JSON.stringify(asFirst.body)).not.toContain("enemies");

    const asSecond = await authed(
      "get",
      `/api/series/${seriesId}/character-relationships?contextBookId=${secondBookId}`,
      accessToken,
    );
    expect(asSecond.body[0].effectiveState).toMatchObject({
      description: "enemies",
      status: "ended",
    });
  });
});

describe("character relationship duplicate rule", () => {
  const EDGE = {
    distrusts: { category: "social", directionality: "directed", type: "distrusts" },
    mentorOf: { category: "mentorship", directionality: "directed", type: "mentor_of" },
    pupilOf: { category: "mentorship", directionality: "directed", type: "pupil_of" },
    stepChildOf: { category: "family", directionality: "directed", type: "step_child_of" },
    stepParentOf: { category: "family", directionality: "directed", type: "step_parent_of" },
  } as const;

  type Pair = { accessToken: string; alice: string; bob: string };

  async function seedPair(): Promise<Pair> {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    return { accessToken, alice, bob };
  }

  function between(source: string, target: string): Record<string, string> {
    return { sourceCharacterId: source, targetCharacterId: target };
  }

  function customType(
    name: string,
    directionality: "directed" | "symmetric",
  ): Record<string, string> {
    return { category: "custom", customType: name, directionality, type: "custom" };
  }

  function orderedIds(first: string, second: string): { greater: string; smaller: string } {
    if (first > second) {
      return { greater: first, smaller: second };
    }
    return { greater: second, smaller: first };
  }

  it("rejects the inverse of an existing directed relationship", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const mentorship = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);

    const inverse = await createRelationship(accessToken, {
      ...EDGE.pupilOf,
      ...between(bob, alice),
    });
    expect(inverse.status).toBe(HttpStatus.CONFLICT);
    expect(inverse.body.code).toBe("relationship_duplicate");
  });

  it("allows the reverse of a one-way relationship that has no inverse", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const forward = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(alice, bob),
    });
    expect(forward.status).toBe(HttpStatus.CREATED);

    const reverse = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(bob, alice),
    });
    expect(reverse.status).toBe(HttpStatus.CREATED);
  });

  it("rejects a one-way relationship repeated in the same direction", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const forward = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(alice, bob),
    });
    expect(forward.status).toBe(HttpStatus.CREATED);
    const reverse = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(bob, alice),
    });
    expect(reverse.status).toBe(HttpStatus.CREATED);

    const repeat = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(alice, bob),
    });
    expect(repeat.status).toBe(HttpStatus.CONFLICT);
    expect(repeat.body.code).toBe("relationship_duplicate");
  });

  it("allows the same directed type in the reverse direction as a different relationship", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const forward = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(forward.status).toBe(HttpStatus.CREATED);

    const reverse = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(bob, alice),
    });
    expect(reverse.status).toBe(HttpStatus.CREATED);
  });

  it("allows another directed type between the pair in the opposite direction", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const mentorship = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);

    const distrust = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(bob, alice),
    });
    expect(distrust.status).toBe(HttpStatus.CREATED);
  });

  it("rejects a patch that turns a relationship into the inverse of an existing one", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const mentorship = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);
    const distrust = await createRelationship(accessToken, {
      ...EDGE.distrusts,
      ...between(bob, alice),
    });
    expect(distrust.status).toBe(HttpStatus.CREATED);

    const patched = await authed(
      "patch",
      `/api/character-relationships/${distrust.body.id}`,
      accessToken,
    ).send({ category: "mentorship", type: "pupil_of" });
    expect(patched.status).toBe(HttpStatus.CONFLICT);
    expect(patched.body.code).toBe("relationship_duplicate");
  });

  it("accepts a label-only patch of a relationship", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const mentorship = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);

    const patched = await authed(
      "patch",
      `/api/character-relationships/${mentorship.body.id}`,
      accessToken,
    ).send({ sourceLabel: "Headmaster" });
    expect(patched.status).toBe(HttpStatus.OK);
    expect(patched.body).toMatchObject({
      id: mentorship.body.id,
      sourceLabel: "Headmaster",
      type: "mentor_of",
    });
  });

  it("accepts a patch that sends the relationship's own type again", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const mentorship = await createRelationship(accessToken, {
      ...EDGE.mentorOf,
      ...between(alice, bob),
    });
    expect(mentorship.status).toBe(HttpStatus.CREATED);

    const patched = await authed(
      "patch",
      `/api/character-relationships/${mentorship.body.id}`,
      accessToken,
    ).send({ category: "mentorship", type: "mentor_of" });
    expect(patched.status).toBe(HttpStatus.OK);
    expect(patched.body).toMatchObject({ id: mentorship.body.id, type: "mentor_of" });
  });

  it("allows the same directed custom name in both directions", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const forward = await createRelationship(accessToken, {
      ...customType("Sworn rival", "directed"),
      ...between(alice, bob),
    });
    expect(forward.status).toBe(HttpStatus.CREATED);

    const reverse = await createRelationship(accessToken, {
      ...customType("Sworn rival", "directed"),
      ...between(bob, alice),
    });
    expect(reverse.status).toBe(HttpStatus.CREATED);
  });

  it("rejects a symmetric custom name repeated in the reversed order with another case", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const first = await createRelationship(accessToken, {
      ...customType("Oath kin", "symmetric"),
      ...between(alice, bob),
    });
    expect(first.status).toBe(HttpStatus.CREATED);

    const reversed = await createRelationship(accessToken, {
      ...customType("oath kin", "symmetric"),
      ...between(bob, alice),
    });
    expect(reversed.status).toBe(HttpStatus.CONFLICT);
    expect(reversed.body.code).toBe("relationship_duplicate");
  });

  it("rejects a symmetric custom name that reverses an existing directed one", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const { greater, smaller } = orderedIds(alice, bob);
    const directed = await createRelationship(accessToken, {
      ...customType("Sworn rival", "directed"),
      ...between(greater, smaller),
    });
    expect(directed.status).toBe(HttpStatus.CREATED);

    const symmetric = await createRelationship(accessToken, {
      ...customType("sworn rival", "symmetric"),
      ...between(smaller, greater),
    });
    expect(symmetric.status).toBe(HttpStatus.CONFLICT);
    expect(symmetric.body.code).toBe("relationship_duplicate");
  });

  it("rejects a directed custom name that reverses an existing symmetric one", async () => {
    const { accessToken, alice, bob } = await seedPair();
    const { greater, smaller } = orderedIds(alice, bob);
    const symmetric = await createRelationship(accessToken, {
      ...customType("Sworn rival", "symmetric"),
      ...between(smaller, greater),
    });
    expect(symmetric.status).toBe(HttpStatus.CREATED);

    const directed = await createRelationship(accessToken, {
      ...customType("sworn rival", "directed"),
      ...between(greater, smaller),
    });
    expect(directed.status).toBe(HttpStatus.CONFLICT);
    expect(directed.body.code).toBe("relationship_duplicate");
  });

  it("stores exactly one of two concurrent equivalent creates", async () => {
    const { accessToken, alice, bob } = await seedPair();

    const responses = await Promise.all([
      createRelationship(accessToken, { ...EDGE.stepParentOf, ...between(alice, bob) }),
      createRelationship(accessToken, { ...EDGE.stepChildOf, ...between(bob, alice) }),
    ]);

    const statuses = responses.map((res) => res.status).sort((left, right) => left - right);
    expect(statuses).toEqual([HttpStatus.CREATED, HttpStatus.CONFLICT]);
    const rejected = responses.find((res) => res.status === HttpStatus.CONFLICT);
    expect(rejected?.body.code).toBe("relationship_duplicate");
    const pair = await authed("get", "/api/character-relationships", accessToken).query({
      otherCharacterId: bob,
      scope: "character",
      scopeId: alice,
    });
    expect(pair.status).toBe(HttpStatus.OK);
    expect(pair.body.totalCount).toBe(1);
  });
});

describe("GET /api/character-relationships/owned", () => {
  const OWNED = "/api/character-relationships/owned";
  const TRASH_STAMPS = {
    deletedAt: new Date("2026-01-01T00:00:00.000Z"),
    purgeAt: new Date("2026-02-01T00:00:00.000Z"),
  } as const;

  async function seedWholeHidden(): Promise<{
    accessToken: string;
    alice: string;
    bob: string;
    bookId: string;
    relationshipId: string;
  }> {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, { readingStatus: "finished" });
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "family",
      directionality: "symmetric",
      initialBookStates: [{ bookId, hideRelationshipAsSpoiler: true, status: "active" }],
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "spouse_of",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    return { accessToken, alice, bob, bookId, relationshipId: created.body.id };
  }

  it("lists a whole-hidden relationship for its owner with its real type and flags while the reader list omits it", async () => {
    const seed = await seedWholeHidden();

    const reader = await authed(
      "get",
      `/api/character-relationships?scope=book&scopeId=${seed.bookId}`,
      seed.accessToken,
    );
    const owned = await authed("get", `${OWNED}?bookId=${seed.bookId}`, seed.accessToken);

    expect(reader.status).toBe(HttpStatus.OK);
    expect(reader.body.totalCount).toBe(0);
    expect(owned.status).toBe(HttpStatus.OK);
    expect(owned.body.totalCount).toBe(1);
    expect(owned.body.items[0]).toMatchObject({
      category: "family",
      id: seed.relationshipId,
      type: "spouse_of",
    });
    expect(owned.body.items[0].bookStates).toEqual([
      expect.objectContaining({ bookId: seed.bookId, hideRelationshipAsSpoiler: true }),
    ]);
  });

  it("finds the hidden relationship by its pair and type but not by an unrelated type", async () => {
    const seed = await seedWholeHidden();
    const pair = `characterId=${seed.alice}&otherCharacterId=${seed.bob}`;

    const matching = await authed(
      "get",
      `${OWNED}?${pair}&relationshipTypes=spouse_of`,
      seed.accessToken,
    );
    const unrelated = await authed(
      "get",
      `${OWNED}?${pair}&relationshipTypes=friend_of`,
      seed.accessToken,
    );

    expect(matching.body.items.map((item: { id: string }) => item.id)).toEqual([
      seed.relationshipId,
    ]);
    expect(unrelated.body.totalCount).toBe(0);
    expect(unrelated.body.items).toEqual([]);
  });

  it("rejects both anchors, no anchor and a counterpart equal to the anchor with 400", async () => {
    const seed = await seedWholeHidden();

    const both = await authed(
      "get",
      `${OWNED}?bookId=${seed.bookId}&characterId=${seed.alice}`,
      seed.accessToken,
    );
    const neither = await authed("get", OWNED, seed.accessToken);
    const selfPair = await authed(
      "get",
      `${OWNED}?characterId=${seed.alice}&otherCharacterId=${seed.alice}`,
      seed.accessToken,
    );

    expect(both.status).toBe(HttpStatus.BAD_REQUEST);
    expect(neither.status).toBe(HttpStatus.BAD_REQUEST);
    expect(selfPair.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it("returns 404 for another user's book or character", async () => {
    const seed = await seedWholeHidden();
    const stranger = await context.registerVerifyAndLogin({ email: "stranger@example.com" });

    const foreignBook = await authed("get", `${OWNED}?bookId=${seed.bookId}`, stranger.accessToken);
    const foreignCharacter = await authed(
      "get",
      `${OWNED}?characterId=${seed.alice}`,
      stranger.accessToken,
    );

    expect(foreignBook.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreignBook.body.code).toBe("relationship_book_not_found");
    expect(foreignCharacter.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreignCharacter.body.code).toBe("relationship_character_not_found");
  });

  it("leaves out a relationship whose participant is in the trash", async () => {
    const seed = await seedWholeHidden();
    await app.get(PrismaService).character.update({ data: TRASH_STAMPS, where: { id: seed.bob } });

    const res = await authed("get", `${OWNED}?bookId=${seed.bookId}`, seed.accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totalCount).toBe(0);
    expect(res.body.items).toEqual([]);
  });

  it("answers a duplicate of a hidden relationship with the bare duplicate code", async () => {
    const seed = await seedWholeHidden();

    const duplicate = await createRelationship(seed.accessToken, {
      category: "family",
      directionality: "symmetric",
      sourceCharacterId: seed.bob,
      targetCharacterId: seed.alice,
      type: "spouse_of",
    });

    expect(duplicate.status).toBe(HttpStatus.CONFLICT);
    expect(duplicate.body.code).toBe("relationship_duplicate");
    expect(JSON.stringify(duplicate.body)).not.toContain(seed.relationshipId);
    expect(duplicate.body).not.toHaveProperty("details");
  });
});

describe("character relationship direction change", () => {
  it("flips a one-way relationship in place, keeps its book states, and stays put on a replay", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    await linkToBook(accessToken, bookId, [alice, bob]);
    const created = await createRelationship(accessToken, {
      category: "romantic",
      directionality: "directed",
      initialBookStates: [{ bookId, description: "from afar", introducedPage: 12 }],
      sourceCharacterId: alice,
      sourceLabel: "admirer",
      targetCharacterId: bob,
      targetLabel: "idol",
      type: "unrequited_love_for",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    const path = `/api/character-relationships/${created.body.id}`;

    for (const sourceCharacterId of [bob, bob]) {
      const patched = await authed("patch", path, accessToken).send({ sourceCharacterId });
      expect(patched.status).toBe(HttpStatus.OK);
      expect(patched.body).toMatchObject({
        bookStates: created.body.bookStates,
        id: created.body.id,
        sourceCharacterId: bob,
        sourceLabel: "idol",
        targetCharacterId: alice,
        targetLabel: "admirer",
        type: "unrequited_love_for",
      });
    }
  });

  it("rejects a source outside the pair and keeps the relationship as it was", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const alice = await createCharacter(accessToken, "Alice");
    const bob = await createCharacter(accessToken, "Bob");
    const carol = await createCharacter(accessToken, "Carol");
    const created = await createRelationship(accessToken, {
      category: "social",
      directionality: "directed",
      sourceCharacterId: alice,
      targetCharacterId: bob,
      type: "distrusts",
    });
    const path = `/api/character-relationships/${created.body.id}`;

    const patched = await authed("patch", path, accessToken).send({ sourceCharacterId: carol });
    expect(patched.status).toBe(HttpStatus.BAD_REQUEST);
    expect(patched.body).toMatchObject({ code: "validation_failed" });

    const stored = await authed("get", `${path}/edit`, accessToken);
    expect(stored.body).toMatchObject({ sourceCharacterId: alice, targetCharacterId: bob });
  });
});
