"use client";

import type { BookDetailsView } from "@app/shared";

import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";

import { GRAPH_WORKSPACE_VIEWS } from "../../model/workspace/graph-workspace-params";
import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";
import { GraphMapHelpPopover } from "./graph-map-help-popover";

type GraphWorkspaceHeaderHelpPanel = {
  isOpen: boolean;
  onToggle: () => void;
  panelId: string;
  triggerId: string;
};

type GraphWorkspaceHeaderParams = Pick<GraphWorkspaceParams, "path" | "treeScope" | "view">;

export function GraphWorkspaceHeader({
  book,
  helpPanel,
  params,
}: {
  book: BookDetailsView;
  helpPanel: GraphWorkspaceHeaderHelpPanel;
  params: GraphWorkspaceHeaderParams;
}) {
  const t = useTranslations("relationships.workspace.header");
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl font-semibold text-ink sm:text-3xl">
              {t("title")}
            </h1>
            <TitleLeaf />
          </div>
          <HeaderHelpTrigger helpPanel={helpPanel} params={params} />
        </div>
        <div className="grid max-w-3xl text-sm text-muted-foreground">
          {GRAPH_WORKSPACE_VIEWS.map((leadView) => {
            const isCurrent = leadView === params.view;

            return (
              <p
                aria-hidden={isCurrent ? undefined : true}
                className={cn("col-start-1 row-start-1", !isCurrent && "invisible")}
                key={leadView}
              >
                {t(`lead.${leadView}`)}
              </p>
            );
          })}
        </div>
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

function HeaderHelpTrigger({
  helpPanel,
  params,
}: {
  helpPanel: GraphWorkspaceHeaderHelpPanel;
  params: GraphWorkspaceHeaderParams;
}) {
  const t = useTranslations("relationships.workspace.help");

  if (params.path) return <GraphMapHelpPopover topic="path" />;

  switch (params.view) {
    case "network":
      return <GraphMapHelpPopover topic="network" />;
    case "person":
    case "tree":
      return (
        <Button
          aria-controls={helpPanel.panelId}
          aria-expanded={helpPanel.isOpen}
          id={helpPanel.triggerId}
          onClick={helpPanel.onToggle}
          size="sm"
          type="button"
          variant="secondary"
        >
          <CircleHelp aria-hidden />
          {t("trigger")}
        </Button>
      );
    default:
      return assertNever(params.view);
  }
}
