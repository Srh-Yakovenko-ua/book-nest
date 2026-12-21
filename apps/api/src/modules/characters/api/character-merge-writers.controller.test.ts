import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { acquireAdvisoryLock } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { LOCK_HOLDER_TRANSACTION, waitForLockWaiter } from "../../../test/lock-waiters.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { CharactersModule } from "../characters.module.js";
import { CHARACTER_PURGE_QUEUE_NAME } from "../domain/character-purge.js";
import { buildLineageLockKey } from "../domain/character-relationship-graph.js";
import { characterMergeLockFor } from "../infrastructure/character-merge-lock.js";
import { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";

type Method = "patch" | "post" | "put";

type Scenario = {
  freeBook: string;
  groupId: string;
  loser: string;
  sharedBook: string;
  survivor: string;
};

type Writer = {
  name: string;
  toRequest: (scenario: Scenario) => { body: object; method: Method; path: string };
};

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

const storageStub = {
  delete: (): Promise<void> => Promise.resolve(),
  get: (): Promise<Buffer> => Promise.resolve(Buffer.alloc(0)),
  publicUrl: (key: string): string => `http://test.local/${key}`,
  put: (): Promise<void> => Promise.resolve(),
};

const WRITERS: Writer[] = [
  {
    name: "linking the character to a book",
    toRequest: ({ freeBook, loser }) => ({
      body: { bookProfile: { importance: "supporting" }, characterId: loser, mode: "existing" },
      method: "post",
      path: `/api/books/${freeBook}/characters`,
    }),
  },
  {
    name: "updating the book profile",
    toRequest: ({ loser, sharedBook }) => ({
      body: { importance: "supporting" },
      method: "patch",
      path: `/api/books/${sharedBook}/characters/${loser}`,
    }),
  },
  {
    name: "updating the character",
    toRequest: ({ loser }) => ({
      body: { name: "Renamed" },
      method: "patch",
      path: `/api/characters/${loser}`,
    }),
  },
  {
    name: "creating a form",
    toRequest: ({ loser }) => ({
      body: { name: "Wolf" },
      method: "post",
      path: `/api/characters/${loser}/forms`,
    }),
  },
  {
    name: "creating a theory",
    toRequest: ({ loser }) => ({
      body: { characterId: loser, text: "A double agent" },
      method: "post",
      path: "/api/character-theories",
    }),
  },
  {
    name: "creating a group with the character",
    toRequest: ({ loser }) => ({
      body: { members: [{ characterId: loser }], name: "House Stark", type: "house" },
      method: "post",
      path: "/api/character-groups",
    }),
  },
  {
    name: "adding the character to a group",
    toRequest: ({ groupId, loser }) => ({
      body: {},
      method: "put",
      path: `/api/character-groups/${groupId}/members/${loser}`,
    }),
  },
  {
    name: "creating a relationship",
    toRequest: ({ loser, survivor }) => ({
      body: {
        category: "social",
        directionality: "symmetric",
        sourceCharacterId: loser,
        targetCharacterId: survivor,
        type: "friend_of",
      },
      method: "post",
      path: "/api/character-relationships",
    }),
  },
];

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let reader: AuthenticatedUser;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, CharactersModule],
    [
      { provide: StoragePort, useValue: storageStub },
      { provide: getQueueToken(CHARACTER_PURGE_QUEUE_NAME), useValue: queueStub },
    ],
  );
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  context.reset();
  reader = await context.registerVerifyAndLogin();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function createCharacter(name: string): Promise<string> {
  return createdId(
    await send({ body: { character: { name } }, method: "post", path: "/api/characters" }),
  );
}

function createdId(response: request.Response): string {
  expect(response.status).toBe(HttpStatus.CREATED);
  return response.body.id;
}

async function seedScenario(): Promise<Scenario> {
  const createBook = async (title: string): Promise<string> =>
    createdId(
      await send({
        body: { authors: [{ name: "Frank Herbert" }], ownershipStatus: "owned", title },
        method: "post",
        path: "/api/books",
      }),
    );
  const sharedBook = await createBook("Dune");
  const freeBook = await createBook("Dune Messiah");
  const survivor = await createCharacter("Survivor");
  const loser = await createCharacter("Loser");
  await prisma.bookCharacter.create({
    data: { bookId: sharedBook, characterId: loser, importance: "supporting" },
  });
  const groupId = createdId(
    await send({
      body: { name: "House Atreides", type: "house" },
      method: "post",
      path: "/api/character-groups",
    }),
  );
  return { freeBook, groupId, loser, sharedBook, survivor };
}

async function send({
  body,
  method,
  path,
}: {
  body: object;
  method: Method;
  path: string;
}): Promise<request.Response> {
  const server = request(app.getHttpServer());
  const response = await server[method](path)
    .set("Authorization", `Bearer ${reader.accessToken}`)
    .send(body);
  return response;
}

describe("writers that arrive while a merge removes the character", () => {
  it.each(WRITERS)("answers 404 when $name", async ({ toRequest }) => {
    const scenario = await seedScenario();

    const pending = await prisma.$transaction(async (tx) => {
      await acquireAdvisoryLock(characterMergeLockFor(reader.userId), tx);
      const response = send(toRequest(scenario));
      await waitForLockWaiter(prisma);
      await tx.character.delete({ where: { id: scenario.loser } });
      return { response };
    }, LOCK_HOLDER_TRANSACTION);

    expect((await pending.response).status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("two parental links on different pairs at the same time", () => {
  const parentOf = (sourceCharacterId: string, targetCharacterId: string) => ({
    body: {
      category: "family",
      directionality: "directed",
      sourceCharacterId,
      targetCharacterId,
      type: "biological_parent_of",
    },
    method: "post" as const,
    path: "/api/character-relationships",
  });

  it("sees the link that commits while it waits and reports the lineage cycle", async () => {
    const [alice, bob, carol] = [
      await createCharacter("Alice"),
      await createCharacter("Bob"),
      await createCharacter("Carol"),
    ];
    createdId(await send(parentOf(alice, bob)));

    const pending = await prisma.$transaction(async (tx) => {
      const relationships = app.get(CharacterRelationshipsRepository);
      await relationships.acquireRelationshipLock({ key: buildLineageLockKey(reader.userId) }, tx);
      const response = send(parentOf(carol, alice));
      await waitForLockWaiter(prisma);
      await relationships.createRelationship(
        {
          category: "family",
          customType: null,
          directionality: "directed",
          isCanonical: false,
          sourceCharacterId: bob,
          sourceLabel: null,
          targetCharacterId: carol,
          targetLabel: null,
          type: "biological_parent_of",
          userId: reader.userId,
        },
        tx,
      );
      return { response };
    }, LOCK_HOLDER_TRANSACTION);

    const refused = await pending.response;
    expect(refused.status).toBe(HttpStatus.CONFLICT);
    expect(refused.body).toMatchObject({
      code: "relationship_rule_warning",
      details: { findings: [{ rule: "lineage_cycle" }] },
    });
  });

  it("lets only one of the two links that would close a cycle through", async () => {
    const [alice, bob, carol] = [
      await createCharacter("Alice"),
      await createCharacter("Bob"),
      await createCharacter("Carol"),
    ];
    createdId(await send(parentOf(alice, bob)));

    const responses = await Promise.all([send(parentOf(bob, carol)), send(parentOf(carol, alice))]);

    expect(new Set(responses.map((response) => response.status))).toEqual(
      new Set([HttpStatus.CONFLICT, HttpStatus.CREATED]),
    );
  });
});
