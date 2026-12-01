"use client";

import type { BookDetailsView } from "@app/shared";

import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";

type GraphWorkspaceBreadcrumbProps = {
  book: BookDetailsView;
  nested?: { label: string; onOpenMap: () => void };
};

export function GraphWorkspaceBreadcrumb({ book, nested }: GraphWorkspaceBreadcrumbProps) {
  const t = useTranslations("relationships.workspace.header");

  return (
    <nav aria-label={t("breadcrumb")}>
      <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <li>
          <Link className="hover:text-foreground" href={`/books/${book.id}`}>
            {book.title}
          </Link>
        </li>
        <li aria-hidden>/</li>
        <li>
          <Link className="hover:text-foreground" href={getBookCharactersListPath(book.id)}>
            {t("characters")}
          </Link>
        </li>
        <li aria-hidden>/</li>
        {nested === undefined ? (
          <li aria-current="page">{t("title")}</li>
        ) : (
          <>
            <li>
              <button
                className="cursor-pointer hover:text-foreground"
                onClick={nested.onOpenMap}
                type="button"
              >
                {t("title")}
              </button>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page">{nested.label}</li>
          </>
        )}
      </ol>
    </nav>
  );
}
