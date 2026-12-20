import type { INestApplication } from "@nestjs/common";

import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { BooksModule } from "../books.module.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const MAX_STORE_LINKS = 20;

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, ListsModule]);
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

function addStoreLink(
  accessToken: string,
  bookId: string,
  body: Record<string, unknown>,
): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/${bookId}/store-links`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function createBook(accessToken: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post("/api/books")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

async function createDune(accessToken: string): Promise<string> {
  const created = await createBook(accessToken, {
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "want_to_buy",
    title: "Dune",
  });
  return created.body.id;
}

function editStoreLink(
  accessToken: string,
  bookId: string,
  linkId: string,
  body: Record<string, unknown>,
): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/books/${bookId}/store-links/${linkId}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function getBook(accessToken: string, bookId: string): request.Test {
  return request(app.getHttpServer())
    .get(`/api/books/${bookId}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function listStoreLinks(accessToken: string, bookId: string): request.Test {
  return request(app.getHttpServer())
    .get(`/api/books/${bookId}/store-links`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function ownershipWantToBuy(
  accessToken: string,
  bookId: string,
  body: Record<string, unknown>,
): request.Test {
  return request(app.getHttpServer())
    .post(`/api/books/${bookId}/ownership/want-to-buy`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function removeStoreLink(accessToken: string, bookId: string, linkId: string): request.Test {
  return request(app.getHttpServer())
    .delete(`/api/books/${bookId}/store-links/${linkId}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

describe("POST /api/books/:id/store-links", () => {
  it("returns 401 without an Authorization header", async () => {
    const res = await request(app.getHttpServer()).post(`/api/books/${MISSING_UUID}/store-links`);

    expect(res.status).toBe(401);
  });

  it("creates a store link and returns its view", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 299.99,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      bookId,
      currency: "UAH",
      price: 299.99,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    expect(typeof res.body.id).toBe("string");
  });

  it("defaults the currency to UAH when only a price is given", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      price: 150,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(201);
    expect(res.body.currency).toBe("UAH");
  });

  it("returns 404 for a book that belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const bookId = await createDune(owner.accessToken);
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await addStoreLink(stranger.accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(404);
  });

  it("returns 409 when the same URL is added twice", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo Mirror",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(409);
  });

  it("returns 409 when the per-book link limit is reached", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    for (let index = 0; index < MAX_STORE_LINKS; index += 1) {
      await addStoreLink(accessToken, bookId, {
        storeName: `Store ${index}`,
        url: `https://store-${index}.example.com/dune`,
      });
    }

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "One too many",
      url: "https://store-overflow.example.com/dune",
    });

    expect(res.status).toBe(409);
  });

  it("accepts an http URL", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "http://yakaboo.ua/dune",
    });

    expect(res.status).toBe(201);
    expect(res.body.url).toBe("http://yakaboo.ua/dune");
  });

  it("returns 400 for a non-http(s) URL scheme", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "ftp://yakaboo.ua/dune",
    });

    expect(res.status).toBe(400);
  });

  it("accepts a zero price", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      price: 0,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(201);
    expect(res.body.price).toBe(0);
  });

  it("returns 400 for a negative price", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      price: -1,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when the store name is missing", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 for a whitespace-only store name", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "   ",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(400);
  });
});

describe("GET /api/books/:id/store-links", () => {
  it("returns the store links with the derived best offer", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 349,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 199.5,
      storeName: "Book24",
      url: "https://book24.ua/dune",
    });
    await addStoreLink(accessToken, bookId, {
      storeName: "No price",
      url: "https://nostore.example.com/dune",
    });

    const res = await listStoreLinks(accessToken, bookId);

    expect(res.status).toBe(200);
    expect(res.body.storeLinks).toHaveLength(3);
    expect(res.body.bestOffer).toEqual({ currency: "UAH", price: 199.5 });
  });

  it("returns an empty list and a null best offer for a book with no links", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await listStoreLinks(accessToken, bookId);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ bestOffer: null, storeLinks: [] });
  });

  it("returns 404 for a book that belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const bookId = await createDune(owner.accessToken);
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await listStoreLinks(stranger.accessToken, bookId);

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/books/:id/store-links/:linkId", () => {
  it("edits an existing store link", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 299.99,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    const res = await editStoreLink(accessToken, bookId, created.body.id, {
      currency: "EUR",
      price: 12.5,
      storeName: "Book Depository",
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      currency: "EUR",
      price: 12.5,
      storeName: "Book Depository",
      url: "https://yakaboo.ua/dune",
    });
  });

  it("keeps the stored currency when a price-only patch omits the currency", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "EUR",
      price: 20,
      storeName: "Book Depository",
      url: "https://bookdepository.com/dune",
    });

    const res = await editStoreLink(accessToken, bookId, created.body.id, { price: 12.5 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ currency: "EUR", price: 12.5 });
  });

  it("updates the currency when it is explicitly provided", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "EUR",
      price: 20,
      storeName: "Book Depository",
      url: "https://bookdepository.com/dune",
    });

    const res = await editStoreLink(accessToken, bookId, created.body.id, { currency: "USD" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ currency: "USD", price: 20 });
  });

  it("keeps the stored currency when the price is cleared", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "EUR",
      price: 20,
      storeName: "Book Depository",
      url: "https://bookdepository.com/dune",
    });

    const res = await editStoreLink(accessToken, bookId, created.body.id, { price: null });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ currency: "EUR", price: null });
  });

  it("returns 404 for a store link that belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const bookId = await createDune(owner.accessToken);
    const created = await addStoreLink(owner.accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await editStoreLink(stranger.accessToken, bookId, created.body.id, {
      storeName: "Hijacked",
    });

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/books/:id/store-links/:linkId", () => {
  it("removes a store link and returns 200 with the removal receipt", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "EUR",
      price: 12.5,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    const res = await removeStoreLink(accessToken, bookId, created.body.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      bookId,
      generation: 2,
      linkId: created.body.id,
      payload: {
        currency: "EUR",
        price: 12.5,
        storeName: "Yakaboo",
        url: "https://yakaboo.ua/dune",
      },
    });

    const after = await listStoreLinks(accessToken, bookId);
    expect(after.body.storeLinks).toHaveLength(0);
  });

  it("counts an edit between the add and the delete in the receipt generation", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    await editStoreLink(accessToken, bookId, created.body.id, { storeName: "Yakaboo UA" });

    const res = await removeStoreLink(accessToken, bookId, created.body.id);

    expect(res.body).toMatchObject({ generation: 3, payload: { storeName: "Yakaboo UA" } });
  });

  it("counts a link created by the want-to-buy action in the receipt generation", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });
    await ownershipWantToBuy(accessToken, created.body.id, {
      storeLink: { storeName: "Yakaboo", url: "https://yakaboo.ua/dune" },
    });
    const links = await listStoreLinks(accessToken, created.body.id);

    const res = await removeStoreLink(accessToken, created.body.id, links.body.storeLinks[0].id);

    expect(res.body.generation).toBe(2);
  });

  it("counts a want-to-buy update of an existing link in the receipt generation", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await createBook(accessToken, {
      authors: [{ name: "Frank Herbert" }],
      title: "Dune",
    });
    const link = await addStoreLink(accessToken, created.body.id, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    await ownershipWantToBuy(accessToken, created.body.id, {
      storeLink: { price: 300, storeName: "Yakaboo", url: "https://yakaboo.ua/dune" },
    });

    const res = await removeStoreLink(accessToken, created.body.id, link.body.id);

    expect(res.body).toMatchObject({ generation: 3, payload: { currency: "UAH", price: 300 } });
  });

  it("leaves the book updatedAt untouched across store link add, edit and delete", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);
    const before = await getBook(accessToken, bookId);
    const created = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    await editStoreLink(accessToken, bookId, created.body.id, { price: 99 });
    await removeStoreLink(accessToken, bookId, created.body.id);

    const after = await getBook(accessToken, bookId);

    expect(after.body.updatedAt).toBe(before.body.updatedAt);
  });

  it("returns 404 when the link id belongs to another book of the same user", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const duneId = await createDune(accessToken);
    const otherBook = await createBook(accessToken, {
      authors: [{ name: "Ursula K. Le Guin" }],
      title: "The Dispossessed",
    });
    const created = await addStoreLink(accessToken, duneId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    const res = await removeStoreLink(accessToken, otherBook.body.id, created.body.id);

    expect(res.status).toBe(404);
    const after = await listStoreLinks(accessToken, duneId);
    expect(after.body.storeLinks).toHaveLength(1);
  });

  it("returns 404 for a link id that does not exist", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await removeStoreLink(accessToken, bookId, MISSING_UUID);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("LINK_NOT_FOUND");
  });

  it("returns 404 for a store link that belongs to another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const bookId = await createDune(owner.accessToken);
    const created = await addStoreLink(owner.accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await removeStoreLink(stranger.accessToken, bookId, created.body.id);

    expect(res.status).toBe(404);

    const after = await listStoreLinks(owner.accessToken, bookId);
    expect(after.body.storeLinks).toHaveLength(1);
  });
});

describe("POST /api/books/:id/store-links with expectedGeneration", () => {
  async function removeYakabooLink(
    accessToken: string,
  ): Promise<{ bookId: string; receipt: request.Response }> {
    const bookId = await createDune(accessToken);
    const created = await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 299.99,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    const receipt = await removeStoreLink(accessToken, bookId, created.body.id);
    return { bookId, receipt };
  }

  it("marks an unguarded add as created", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.body.outcome).toBe("created");
  });

  it("returns the removed link as a new link with outcome created", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, receipt } = await removeYakabooLink(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      ...receipt.body.payload,
      expectedGeneration: receipt.body.generation,
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      bookId,
      currency: "UAH",
      outcome: "created",
      price: 299.99,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });
    expect(res.body.id).not.toBe(receipt.body.linkId);
  });

  it("answers a repeated return with already_present and keeps a single link", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, receipt } = await removeYakabooLink(accessToken);
    const returnBody = { ...receipt.body.payload, expectedGeneration: receipt.body.generation };
    const first = await addStoreLink(accessToken, bookId, returnBody);

    const second = await addStoreLink(accessToken, bookId, returnBody);

    expect(second.body).toMatchObject({ id: first.body.id, outcome: "already_present" });
    const after = await listStoreLinks(accessToken, bookId);
    expect(after.body.storeLinks).toHaveLength(1);
  });

  it("returns 409 STORE_LINK_RETURN_STALE when another link was added after the removal", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, receipt } = await removeYakabooLink(accessToken);
    await addStoreLink(accessToken, bookId, {
      storeName: "Book Club",
      url: "https://bookclub.ua/dune",
    });

    const res = await addStoreLink(accessToken, bookId, {
      ...receipt.body.payload,
      expectedGeneration: receipt.body.generation,
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("STORE_LINK_RETURN_STALE");
    const after = await listStoreLinks(accessToken, bookId);
    expect(after.body.storeLinks.map((link: { storeName: string }) => link.storeName)).toEqual([
      "Book Club",
    ]);
  });

  it("returns 409 DUPLICATE_URL when the same URL was re-added with a different price", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookId, receipt } = await removeYakabooLink(accessToken);
    await addStoreLink(accessToken, bookId, {
      currency: "UAH",
      price: 150,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    const res = await addStoreLink(accessToken, bookId, {
      ...receipt.body.payload,
      expectedGeneration: 3,
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("DUPLICATE_URL");
  });

  it("returns 404 for a guarded return into a book of another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const { bookId, receipt } = await removeYakabooLink(owner.accessToken);
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const res = await addStoreLink(stranger.accessToken, bookId, {
      ...receipt.body.payload,
      expectedGeneration: receipt.body.generation,
    });

    expect(res.status).toBe(404);
  });

  it("returns 400 for a negative expectedGeneration", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createDune(accessToken);

    const res = await addStoreLink(accessToken, bookId, {
      expectedGeneration: -1,
      storeName: "Yakaboo",
      url: "https://yakaboo.ua/dune",
    });

    expect(res.status).toBe(400);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "expectedGeneration" })]),
    );
  });
});
