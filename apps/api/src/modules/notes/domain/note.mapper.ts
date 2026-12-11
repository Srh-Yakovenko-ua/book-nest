import type { MediaView, NoteCharacterView, NoteView, Nullable } from "@app/shared";

import { NoteCategorySchema, NoteEntityTypeSchema } from "@app/shared";

import { resolveSeriesCanonicalAuthors } from "../../series/index.js";
import { type NoteCharacterSource, toNoteCharacterViews } from "./note-characters.js";
import { emptyToNull } from "./note-fields.js";

export type NoteViewMedia = {
  book: Nullable<MediaView>;
  characters: NoteCharacterView[];
  series: Nullable<MediaView>;
};

type NoteMapperSource = {
  book: Nullable<{ firstAuthorName: string; id: string; title: string }>;
  category: Nullable<string>;
  chapter: Nullable<string>;
  createdAt: Date;
  customCategory: Nullable<string>;
  entityType: string;
  id: string;
  isFavorite: boolean;
  isPinned: boolean;
  isSpoiler: boolean;
  page: Nullable<number>;
  series: Nullable<{
    _count: { books: number };
    authors: { author: { id: string; name: string } }[];
    books: {
      authors: { author: { id: string; name: string }; position: number }[];
      createdAt: Date;
      partNumber: Nullable<number>;
    }[];
    id: string;
    name: string;
  }>;
  text: string;
  title: Nullable<string>;
  updatedAt: Date;
};

type NoteMediaSource<TAsset> = NoteCharacterSource<TAsset> & {
  book: Nullable<{ coverMedia: Nullable<TAsset> }>;
  series: Nullable<{ books: { coverMedia: Nullable<TAsset> }[] }>;
};

export function resolveNoteViewMedia<TAsset>({
  buildMedia,
  note,
}: {
  buildMedia: (asset: Nullable<TAsset>) => Nullable<MediaView>;
  note: NoteMediaSource<TAsset>;
}): NoteViewMedia {
  const firstSeriesCover =
    note.series?.books.find((book) => book.coverMedia !== null)?.coverMedia ?? null;
  return {
    book: buildMedia(note.book?.coverMedia ?? null),
    characters: toNoteCharacterViews({ buildMedia, note }),
    series: buildMedia(firstSeriesCover),
  };
}

export function toNoteView(note: NoteMapperSource, media: NoteViewMedia): NoteView {
  return {
    book:
      note.book === null
        ? null
        : {
            author: emptyToNull(note.book.firstAuthorName),
            cover: media.book,
            id: note.book.id,
            title: note.book.title,
          },
    category: note.category === null ? null : NoteCategorySchema.parse(note.category),
    chapter: note.chapter,
    characters: media.characters,
    createdAt: note.createdAt.toISOString(),
    customCategory: note.customCategory,
    entityType: NoteEntityTypeSchema.parse(note.entityType),
    id: note.id,
    isFavorite: note.isFavorite,
    isPinned: note.isPinned,
    isSpoiler: note.isSpoiler,
    page: note.page,
    series:
      note.series === null
        ? null
        : {
            authors: resolveSeriesCanonicalAuthors(note.series).map((author) => author.name),
            booksCount: note.series._count.books,
            cover: media.series,
            id: note.series.id,
            name: note.series.name,
          },
    text: note.text,
    title: note.title,
    updatedAt: note.updatedAt.toISOString(),
  };
}
