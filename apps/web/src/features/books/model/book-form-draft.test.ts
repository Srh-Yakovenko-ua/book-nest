import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  bookFormDraftKey,
  clearBookFormDraftsNotOwnedBy,
  clearLegacyBookFormDrafts,
  readBookFormDraft,
  writeBookFormDraft,
} from "./book-form-draft";

const STORAGE_KEY = "book-form-draft:edit:book-1";

const DRAFT_KEYS = {
  legacyCreate: "book-form-draft:create",
  legacyEdit: "book-form-draft:edit:book-1",
  userABCreate: "book-form-draft:user:user-ab:create",
  userACreate: "book-form-draft:user:user-a:create",
  userAEdit: "book-form-draft:user:user-a:edit:book-1",
  userBCreate: "book-form-draft:user:user-b:create",
} as const;

const UNRELATED_KEY = "theme";

const ENGLISH_CREATE_DRAFT: Parameters<typeof writeBookFormDraft>[0]["draft"] = {
  authorSelections: [],
  baseline: null,
  loanContactSelection: null,
  locale: "en",
  publisherEdited: false,
  publisherQuery: "",
  publisherSelection: null,
  seriesSelection: null,
  values: { title: "Kobzar" },
};

function seedEveryAccountsDrafts() {
  for (const key of Object.values(DRAFT_KEYS)) sessionStorage.setItem(key, "{}");
  sessionStorage.setItem(UNRELATED_KEY, "dark");
}

function storedKeys(): Set<string> {
  const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.key(index),
  );
  return new Set(keys.flatMap((key) => (key === null ? [] : [key])));
}

function storeDraft({
  locale,
  values = { title: "Кобзар" },
}: {
  locale: string;
  values?: Record<string, unknown>;
}) {
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      authorSelections: [],
      loanContactSelection: null,
      locale,
      publisherEdited: false,
      publisherQuery: "",
      publisherSelection: null,
      seriesSelection: null,
      values,
    }),
  );
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("readBookFormDraft", () => {
  it("restores an edit draft after a locale switch", () => {
    storeDraft({ locale: "en" });

    const draft = readBookFormDraft({ locale: "uk", storageKey: STORAGE_KEY });

    expect(draft).toMatchObject({ values: { title: "Кобзар" } });
  });

  it("restores a draft without its edit baseline as one that has none", () => {
    storeDraft({ locale: "en" });

    const draft = readBookFormDraft({ locale: "uk", storageKey: STORAGE_KEY });

    expect(draft).toMatchObject({ baseline: null, values: { title: "Кобзар" } });
  });

  it("restores partly typed input exactly as the user left it", () => {
    const unfinishedValues = {
      isbn: "978-61",
      purchaseInfo: { currency: "UAH", expectedPrice: -5, storeUrl: "knyharnia" },
      title: "  Кобзар  ",
    };
    storeDraft({ locale: "en", values: unfinishedValues });

    const draft = readBookFormDraft({ locale: "uk", storageKey: STORAGE_KEY });

    expect(draft?.values).toEqual(unfinishedValues);
  });

  it("drops only the fields whose stored value has the wrong shape for the form", () => {
    storeDraft({
      locale: "en",
      values: { isbn: 978_617, notAFormField: "x", purchaseInfo: "UAH", title: "Кобзар" },
    });

    const draft = readBookFormDraft({ locale: "uk", storageKey: STORAGE_KEY });

    expect(draft?.values).toEqual({ title: "Кобзар" });
  });

  it("reads no draft instead of crashing when session storage refuses access", () => {
    storeDraft({ locale: "en" });
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
      removeItem: vi.fn(),
      setItem: vi.fn(),
    });

    const draft = readBookFormDraft({ locale: "uk", storageKey: STORAGE_KEY });

    expect(draft).toBeNull();
  });
});

describe("bookFormDraftKey", () => {
  it("scopes the draft key to the signed-in user", () => {
    expect(bookFormDraftKey({ bookId: null, userId: "user-a" })).toBe(DRAFT_KEYS.userACreate);
    expect(bookFormDraftKey({ bookId: "book-1", userId: "user-a" })).toBe(DRAFT_KEYS.userAEdit);
    expect(bookFormDraftKey({ bookId: null, userId: "user-b" })).toBe(DRAFT_KEYS.userBCreate);
  });

  it("has no draft key without a signed-in user", () => {
    expect(bookFormDraftKey({ bookId: null, userId: null })).toBeNull();
  });
});

describe("clearBookFormDraftsNotOwnedBy", () => {
  it("removes other accounts' drafts and legacy unscoped ones, keeping the owner's", () => {
    seedEveryAccountsDrafts();

    clearBookFormDraftsNotOwnedBy("user-a");

    expect(storedKeys()).toEqual(
      new Set([DRAFT_KEYS.userACreate, DRAFT_KEYS.userAEdit, UNRELATED_KEY]),
    );
  });
});

describe("clearLegacyBookFormDrafts", () => {
  it("removes only the legacy unscoped drafts, keeping every account's scoped ones", () => {
    seedEveryAccountsDrafts();

    clearLegacyBookFormDrafts();

    expect(storedKeys()).toEqual(
      new Set([
        DRAFT_KEYS.userABCreate,
        DRAFT_KEYS.userACreate,
        DRAFT_KEYS.userAEdit,
        DRAFT_KEYS.userBCreate,
        UNRELATED_KEY,
      ]),
    );
  });
});

describe("book form draft without a storage key", () => {
  it("reads no draft without a storage key", () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => JSON.stringify(ENGLISH_CREATE_DRAFT),
      removeItem: vi.fn(),
      setItem: vi.fn(),
    });

    const draft = readBookFormDraft({ locale: "uk", storageKey: null });

    expect(draft).toBeNull();
  });

  it("writes no draft without a storage key", () => {
    writeBookFormDraft({ draft: ENGLISH_CREATE_DRAFT, storageKey: null });

    expect(storedKeys()).toEqual(new Set());
  });
});
