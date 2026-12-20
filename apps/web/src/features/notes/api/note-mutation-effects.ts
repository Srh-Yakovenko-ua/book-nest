import type { EntityNotesView, NoteEntityType, NoteView, Nullable, Paginator } from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import { z } from "zod";

import { bookKeys } from "@/features/books/api/book-keys";
import { characterKeys } from "@/features/characters/api/character-keys";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";

import type { NotesArchiveScope } from "../model/notes-archive-config";
import type { NotesArchivePart } from "./notes-keys";

import { linkedCharacterIds } from "../model/note-characters";
import { noteEntityRefFromNote } from "../model/note-entity";
import { NOTES_ARCHIVE_SCOPE_BY_ENTITY } from "../model/notes-archive-config";
import { matchesNotesKey, notesKeys } from "./notes-keys";

export type NoteRefreshTiming = "awaited" | "background";

type NoteCharacterScopeParams = z.infer<typeof NoteCharacterScopeParamsSchema>;

type NoteMutation =
  | { kind: "create" | "delete"; note: NoteView }
  | { kind: "update"; note: NoteView; previousCharacterIds: Nullable<readonly string[]> };

type NoteMutationKind = NoteMutation["kind"];

const NOTE_MUTATION_EFFECTS = {
  archiveParts: {
    create: ["list", "facets", "preview", "summary"],
    delete: ["list", "facets", "preview", "summary"],
    update: ["list", "facets", "preview"],
  },
  changesBookNotesCount: { create: true, delete: true, update: false },
  overviewScopes: {
    create: { book: ["books", "series"], series: ["series"] },
    delete: { book: ["books", "series"], series: ["books", "series"] },
    update: { book: ["books", "series"], series: ["series"] },
  },
} as const satisfies {
  archiveParts: Record<NoteMutationKind, readonly NotesArchivePart[]>;
  changesBookNotesCount: Record<NoteMutationKind, boolean>;
  overviewScopes: Record<NoteMutationKind, Record<NoteEntityType, readonly NotesArchiveScope[]>>;
};

const NoteCharacterScopeParamsSchema = z.object({
  character: z.array(z.string()).optional(),
  contextCharacterId: z.string().optional(),
});

const ARCHIVE_KEY_PARAMS_INDEX = 4;

export function cachedBookNoteCharacterIds(
  queryClient: QueryClient,
  { noteId }: { noteId: string },
): Nullable<string[]> {
  const listed = queryClient
    .getQueriesData<InfiniteData<Paginator<NoteView>>>({
      queryKey: notesKeys.archivePart("books", "list"),
    })
    .flatMap(([, data]) => data?.pages.flatMap((page) => page.items) ?? []);
  const previewed = queryClient
    .getQueriesData<Paginator<NoteView>>({ queryKey: notesKeys.archivePart("books", "preview") })
    .flatMap(([, data]) => data?.items ?? []);
  const detailed = queryClient
    .getQueriesData<EntityNotesView>({ queryKey: notesKeys.byBookScope() })
    .flatMap(([, data]) => data?.notes ?? []);
  const cachedVersions = [...listed, ...previewed, ...detailed].filter(({ id }) => id === noteId);

  return cachedVersions.length === 0 ? null : cachedVersions.flatMap(linkedCharacterIds);
}

export async function refreshAfterNoteMutation(
  queryClient: QueryClient,
  mutation: NoteMutation,
): Promise<void> {
  const { kind, note } = mutation;
  const scope = NOTES_ARCHIVE_SCOPE_BY_ENTITY[note.entityType];
  const detailsKey = noteDetailsKey(note);
  const bookId = noteBookId(note);
  const keys: QueryKey[] = [
    ...NOTE_MUTATION_EFFECTS.archiveParts[kind].map((part) => notesKeys.archivePart(scope, part)),
    ...NOTE_MUTATION_EFFECTS.overviewScopes[kind][note.entityType].map((overviewScope) =>
      notesKeys.archivePart(overviewScope, "overview"),
    ),
    ...(detailsKey === null ? [] : [detailsKey]),
    ...(bookId === null ? [] : [bookKeys.chapters(bookId)]),
  ];
  const exactKeys: QueryKey[] =
    bookId !== null && NOTE_MUTATION_EFFECTS.changesBookNotesCount[kind]
      ? [bookKeys.detail(bookId)]
      : [];

  for (const queryKey of exploreSummaryKeys(mutation)) {
    void queryClient.invalidateQueries({ queryKey });
  }
  await Promise.all([
    ...keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    ...exactKeys.map((queryKey) => queryClient.invalidateQueries({ exact: true, queryKey })),
  ]);
}

export function refreshNotesWhenOutcomeUnknown({
  error,
  queryClient,
}: {
  error: unknown;
  queryClient: QueryClient;
}): void {
  if (classifyMutationError(error).kind !== "unknown") return;
  void queryClient.invalidateQueries({ predicate: matchesNotesKey });
  void queryClient.invalidateQueries({ queryKey: characterKeys.exploreSummaryScope() });
}

export function writeUpdatedNote(queryClient: QueryClient, note: NoteView): void {
  const replace = (item: NoteView) => (item.id === note.id ? note : item);
  const scope = NOTES_ARCHIVE_SCOPE_BY_ENTITY[note.entityType];
  const patchItems = (items: NoteView[], queryKey: QueryKey) => {
    const parsed = NoteCharacterScopeParamsSchema.safeParse(queryKey[ARCHIVE_KEY_PARAMS_INDEX]);
    if (!parsed.success) return items.map(replace);
    return keepsNoteInCharacterScope(parsed.data, note)
      ? items.map(replace)
      : items.filter((item) => item.id !== note.id);
  };

  for (const [queryKey, data] of queryClient.getQueriesData<InfiniteData<Paginator<NoteView>>>({
    queryKey: notesKeys.archivePart(scope, "list"),
  })) {
    if (data === undefined) continue;
    queryClient.setQueryData<InfiniteData<Paginator<NoteView>>>(queryKey, {
      ...data,
      pages: data.pages.map((page) => ({ ...page, items: patchItems(page.items, queryKey) })),
    });
  }

  for (const [queryKey, data] of queryClient.getQueriesData<Paginator<NoteView>>({
    queryKey: notesKeys.archivePart(scope, "preview"),
  })) {
    if (data === undefined) continue;
    queryClient.setQueryData<Paginator<NoteView>>(queryKey, {
      ...data,
      items: patchItems(data.items, queryKey),
    });
  }

  const detailsKey = noteDetailsKey(note);
  if (detailsKey === null) return;

  queryClient.setQueryData<EntityNotesView>(detailsKey, (data) =>
    data === undefined ? data : { ...data, notes: data.notes.map(replace) },
  );
}

function exploreSummaryKeys(mutation: NoteMutation): QueryKey[] {
  if (mutation.note.entityType !== "book") return [];
  const previousIds = mutation.kind === "update" ? mutation.previousCharacterIds : [];
  if (previousIds === null) return [characterKeys.exploreSummaryScope()];
  const affectedIds = new Set([...linkedCharacterIds(mutation.note), ...previousIds]);
  return [...affectedIds].map((characterId) => characterKeys.exploreSummary(characterId));
}

function keepsNoteInCharacterScope(params: NoteCharacterScopeParams, note: NoteView): boolean {
  const linkedIds = new Set(linkedCharacterIds(note));
  const { character = [], contextCharacterId } = params;
  if (contextCharacterId !== undefined && !linkedIds.has(contextCharacterId)) return false;
  if (character.length === 0) return true;
  return !note.isSpoiler && character.some((characterId) => linkedIds.has(characterId));
}

function noteBookId(note: NoteView): Nullable<string> {
  const entity = noteEntityRefFromNote(note);
  if (entity === null) return null;

  switch (entity.type) {
    case "book":
      return entity.book.id;
    case "series":
      return null;
    default:
      return assertNever(entity);
  }
}

function noteDetailsKey(note: NoteView): Nullable<QueryKey> {
  const entity = noteEntityRefFromNote(note);
  if (entity === null) return null;

  switch (entity.type) {
    case "book":
      return notesKeys.byBook(entity.book.id);
    case "series":
      return notesKeys.bySeries(entity.series.id);
    default:
      return assertNever(entity);
  }
}
