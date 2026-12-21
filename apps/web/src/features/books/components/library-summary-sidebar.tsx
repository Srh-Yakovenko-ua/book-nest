"use client";

import { useTranslations } from "next-intl";

import { OverviewSection } from "@/components/overview-section";

import type { LibraryBookLinkComponent } from "../model/library-book";
import type {
  LibraryOverviewBook,
  LibraryOverviewGenre,
  LibraryOverviewTag,
} from "./library-overview-blocks";

import {
  LibraryRecentlyAddedBlock,
  LibraryTopGenresBlock,
  LibraryTopTagsBlock,
} from "./library-overview-blocks";

type LibrarySummarySidebarProps = {
  genreAssignmentsTotal?: number;
  isLoading: boolean;
  linkComponent?: LibraryBookLinkComponent;
  recentlyAdded: LibraryOverviewBook[];
  topGenres: LibraryOverviewGenre[];
  topTags: LibraryOverviewTag[];
};

export function LibrarySummarySidebar({
  genreAssignmentsTotal,
  isLoading,
  linkComponent,
  recentlyAdded,
  topGenres,
  topTags,
}: LibrarySummarySidebarProps) {
  const t = useTranslations("books.library.sidebar");

  return (
    <aside
      aria-label={t("title")}
      className="flex flex-col gap-4 max-sm:hidden xl:sticky xl:top-6 xl:w-[19rem] xl:shrink-0"
    >
      <OverviewSection className="sidebar-card-leaf" title={t("topGenres")}>
        <LibraryTopGenresBlock
          assignmentsTotal={genreAssignmentsTotal}
          genres={topGenres}
          isLoading={isLoading}
        />
      </OverviewSection>

      <OverviewSection className="sidebar-card-leaf" title={t("topTags")}>
        <LibraryTopTagsBlock isLoading={isLoading} tags={topTags} />
      </OverviewSection>

      <OverviewSection className="sidebar-card-leaf" title={t("recentlyAdded")}>
        <LibraryRecentlyAddedBlock
          books={recentlyAdded}
          isLoading={isLoading}
          linkComponent={linkComponent}
        />
      </OverviewSection>
    </aside>
  );
}
