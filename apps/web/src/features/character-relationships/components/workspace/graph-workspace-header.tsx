"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";

type GraphWorkspaceHeaderHelp = {
  isOpen: boolean;
  onToggle: () => void;
  panelId: string;
  triggerId: string;
};

export function GraphWorkspaceHeader({
  book,
  decorated,
  help,
}: {
  book: BookDetailsView;
  decorated: boolean;
  help: Nullable<GraphWorkspaceHeaderHelp>;
}) {
  const t = useTranslations("relationships.workspace.header");
  const tHelp = useTranslations("relationships.workspace.help");
  const charactersPath = getBookCharactersListPath(book.id);

  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <nav aria-label={t("breadcrumb")}>
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <li>
              <Link className="hover:text-foreground" href={`/books/${book.id}`}>
                {book.title}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link className="hover:text-foreground" href={charactersPath}>
                {t("characters")}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page">{t("title")}</li>
          </ol>
        </nav>
        {decorated ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-3">
                <h1 className="font-heading text-2xl font-semibold text-ink sm:text-3xl">
                  {t("title")}
                </h1>
                <TitleLeaf />
              </div>
              {help === null ? null : (
                <Button
                  aria-controls={help.panelId}
                  aria-expanded={help.isOpen}
                  id={help.triggerId}
                  onClick={help.onToggle}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <CircleHelp aria-hidden />
                  {tHelp("trigger")}
                </Button>
              )}
            </div>
            <p className="max-w-3xl text-sm text-muted-foreground">{t("personLead")}</p>
          </>
        ) : (
          <h1 className="font-heading text-2xl font-medium">{t("title")}</h1>
        )}
      </div>
      <Button asChild className="self-start sm:self-auto" variant="outline">
        <Link href={charactersPath}>
          <UiIcon name="arrow-left" size={16} />
          {t("back")}
        </Link>
      </Button>
    </header>
  );
}
