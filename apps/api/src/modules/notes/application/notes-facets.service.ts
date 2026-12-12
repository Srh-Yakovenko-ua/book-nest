import type {
  BookNotesFacetsQuery,
  BookNotesFacetsView,
  SeriesNotesFacetsQuery,
  SeriesNotesFacetsView,
} from "@app/shared";

import { Injectable } from "@nestjs/common";

import {
  toCharacterFacets,
  toNoteQuickCounts,
  withoutCategoryDimension,
} from "../domain/note-facets.js";
import { buildBookNotesFacets, buildSeriesNotesFacets } from "../domain/notes-facets-view.js";
import { toSeriesNoteAuthorLinks } from "../domain/series-note-author-links.js";
import { NotesFacetsRepository } from "../infrastructure/notes-facets.repository.js";
import { BookNotesReaderSafetyResolver } from "./book-notes-reader-safety.resolver.js";
import { toBookNotesDataset, toSeriesNotesDataset } from "./note-archive-dataset.js";

@Injectable()
export class NotesFacetsService {
  constructor(
    private readonly facetsRepository: NotesFacetsRepository,
    private readonly readerSafetyResolver: BookNotesReaderSafetyResolver,
  ) {}

  async bookFacets({
    query,
    userId,
  }: {
    query: BookNotesFacetsQuery;
    userId: string;
  }): Promise<BookNotesFacetsView> {
    const readerSafety = await this.readerSafetyResolver.resolve({ query, userId });
    const dataset = toBookNotesDataset({ query, readerSafety, userId });

    const [flagGroups, bookCounts, authorEntityCounts, categoryCounts, characterCounts] =
      await Promise.all([
        this.facetsRepository.bookNoteFlagGroups(dataset),
        this.facetsRepository.bookNoteCounts({ ...dataset, bookIds: undefined }),
        this.facetsRepository.bookNoteCounts({ ...dataset, authorIds: undefined }),
        this.facetsRepository.bookNoteCategoryCounts(withoutCategoryDimension(dataset)),
        this.facetsRepository.bookNoteCharacterCounts({ ...dataset, characterIds: undefined }),
      ]);

    const authorLinks = await this.facetsRepository.bookAuthorLinks(
      authorEntityCounts.map((entry) => entry.entityId),
    );

    return buildBookNotesFacets({
      authorEntityCounts,
      authorLinks,
      bookCounts,
      categoryCounts,
      characters: toCharacterFacets({
        appearanceCounts: characterCounts,
        labelsFromBook: dataset.contextBookId !== undefined,
      }),
      quickCounts: toNoteQuickCounts(flagGroups),
    });
  }

  async seriesFacets({
    query,
    userId,
  }: {
    query: SeriesNotesFacetsQuery;
    userId: string;
  }): Promise<SeriesNotesFacetsView> {
    const dataset = toSeriesNotesDataset({ query, userId });

    const [flagGroups, seriesCounts, authorEntityCounts, genreCounts, categoryCounts] =
      await Promise.all([
        this.facetsRepository.seriesNoteFlagGroups(dataset),
        this.facetsRepository.seriesNoteCounts({ ...dataset, seriesIds: undefined }),
        this.facetsRepository.seriesNoteCounts({ ...dataset, authorIds: undefined }),
        this.facetsRepository.seriesNoteGenreCounts({ ...dataset, genres: undefined }),
        this.facetsRepository.seriesNoteCategoryCounts(withoutCategoryDimension(dataset)),
      ]);

    const authorSources = await this.facetsRepository.seriesCanonicalAuthorSources(
      authorEntityCounts.map((entry) => entry.entityId),
    );

    return buildSeriesNotesFacets({
      authorEntityCounts,
      authorLinks: toSeriesNoteAuthorLinks(authorSources),
      categoryCounts,
      genreCounts,
      quickCounts: toNoteQuickCounts(flagGroups),
      seriesCounts,
    });
  }
}
