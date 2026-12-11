import type { MediaView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { NoteCharacterLinkSource } from "./note-characters.js";

import { hasLinkChanges, planNoteCharacterLinks, toNoteCharacterViews } from "./note-characters.js";
import { toCharacterFacets } from "./note-facets.js";

const USER_ID = "user-1";
const BOOK_ID = "book-1";

type Appearance = NoteCharacterLinkSource<Asset>["bookCharacter"];

type Asset = { url: string };

function link(
  overrides: Partial<Omit<Appearance, "character">> & {
    character?: Partial<Appearance["character"]>;
  } = {},
): NoteCharacterLinkSource<Asset> {
  const { character, ...bookCharacter } = overrides;
  return {
    bookCharacter: {
      bookId: BOOK_ID,
      displayName: null,
      displayNameIsSpoiler: false,
      portraitIsSpoiler: false,
      portraitMedia: null,
      portraitMediaId: null,
      ...bookCharacter,
      character: {
        avatarMedia: null,
        id: "character-1",
        name: "Paul",
        userId: USER_ID,
        ...character,
      },
    },
  };
}

function media(asset: Asset): MediaView {
  return {
    contentType: "image/webp",
    createdAt: "2026-01-01T00:00:00.000Z",
    height: 64,
    id: asset.url,
    kind: "avatar",
    name: null,
    sizeBytes: 1,
    urls: { card: asset.url, full: asset.url, thumb: asset.url },
    width: 64,
  };
}

function views(links: NoteCharacterLinkSource<Asset>[], bookId: Nullable<string> = BOOK_ID) {
  return toNoteCharacterViews({
    buildMedia: (asset) => (asset === null ? null : media(asset)),
    note: { bookId, characterLinks: links, userId: USER_ID },
  });
}

describe("toNoteCharacterViews", () => {
  it("returns no characters for a series note", () => {
    expect(views([link()], null)).toEqual([]);
  });

  it("drops links from another book or another user", () => {
    const result = views([
      link({ bookId: "book-2", character: { id: "character-2" } }),
      link({ character: { id: "character-3", userId: "user-2" } }),
      link(),
    ]);

    expect(result.map(({ characterId }) => characterId)).toEqual(["character-1"]);
  });

  it("masks a spoiler display name and portrait but keeps the safe name", () => {
    const [view] = views([
      link({
        displayName: "Muad'Dib",
        displayNameIsSpoiler: true,
        portraitIsSpoiler: true,
        portraitMedia: { url: "secret.webp" },
        portraitMediaId: "media-1",
      }),
    ]);

    expect(view).toMatchObject({ displayName: null, name: "Paul", portrait: null });
  });

  it("keeps a display name and portrait that are not spoilers", () => {
    const [view] = views([
      link({
        displayName: "Usul",
        portraitMedia: { url: "usul.webp" },
        portraitMediaId: "media-2",
      }),
    ]);

    expect(view?.displayName).toBe("Usul");
    expect(view?.portrait?.urls.thumb).toBe("usul.webp");
  });

  it("orders characters by their visible name", () => {
    const result = views([
      link({ character: { id: "character-2", name: "Стілгар" } }),
      link({ character: { id: "character-3", name: "Алія" } }),
    ]);

    expect(result.map(({ name }) => name)).toEqual(["Алія", "Стілгар"]);
  });
});

describe("planNoteCharacterLinks", () => {
  it("links new ids and unlinks dropped accessible ids", () => {
    const plan = planNoteCharacterLinks({
      current: [
        { bookCharacterId: "bc-1", isAccessible: true },
        { bookCharacterId: "bc-2", isAccessible: true },
      ],
      requestedBookCharacterIds: ["bc-2", "bc-3"],
    });

    expect(plan).toEqual({
      bookCharacterIdsToLink: ["bc-3"],
      bookCharacterIdsToUnlink: ["bc-1"],
      totalLinks: 2,
    });
    expect(hasLinkChanges(plan)).toBe(true);
  });

  it("never unlinks a hidden link and counts it toward the total", () => {
    const plan = planNoteCharacterLinks({
      current: [{ bookCharacterId: "bc-hidden", isAccessible: false }],
      requestedBookCharacterIds: [],
    });

    expect(plan).toEqual({
      bookCharacterIdsToLink: [],
      bookCharacterIdsToUnlink: [],
      totalLinks: 1,
    });
    expect(hasLinkChanges(plan)).toBe(false);
  });
});

describe("toCharacterFacets", () => {
  const counts = [
    {
      characterId: "c-1",
      count: 2,
      displayName: "Usul",
      displayNameIsSpoiler: false,
      name: "Paul",
    },
    { characterId: "c-1", count: 1, displayName: null, displayNameIsSpoiler: false, name: "Paul" },
    {
      characterId: "c-2",
      count: 4,
      displayName: "Muad'Dib",
      displayNameIsSpoiler: true,
      name: "Paul Atreides",
    },
  ];

  it("sums appearances of one character across books under the global name", () => {
    const facets = toCharacterFacets({ appearanceCounts: counts, labelsFromBook: false });

    expect(facets.find(({ id }) => id === "c-1")).toEqual({ count: 3, id: "c-1", name: "Paul" });
  });

  it("labels a book scope with the safe display name", () => {
    const facets = toCharacterFacets({
      appearanceCounts: counts.slice(0, 1).concat(counts.slice(2)),
      labelsFromBook: true,
    });

    expect(facets.find(({ id }) => id === "c-1")?.name).toBe("Usul");
    expect(facets.find(({ id }) => id === "c-2")?.name).toBe("Paul Atreides");
  });
});
