"use client";

import type { BookDetailsView } from "@app/shared";
import type { Ref } from "react";

import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TitleLeaf } from "@/components/title-leaf";
import { Button } from "@/components/ui/button";

import { GRAPH_PATH_IDS } from "./graph-path-ids";
import { GraphWorkspaceBreadcrumb } from "./graph-workspace-breadcrumb";

type GraphPathHeaderProps = {
  book: BookDetailsView;
  isHelpOpen: boolean;
  onBack: () => void;
  onHelpToggle: (trigger: HTMLElement) => void;
  titleRef: Ref<HTMLHeadingElement>;
};

export function GraphPathHeader({
  book,
  isHelpOpen,
  onBack,
  onHelpToggle,
  titleRef,
}: GraphPathHeaderProps) {
  const t = useTranslations("relationships.workspace.path");

  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <GraphWorkspaceBreadcrumb book={book} nested={{ label: t("title"), onOpenMap: onBack }} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center gap-3">
              <h1
                className="font-heading text-2xl font-semibold text-ink outline-none sm:text-3xl"
                id={GRAPH_PATH_IDS.title}
                ref={titleRef}
                tabIndex={-1}
              >
                {t("title")}
              </h1>
              <TitleLeaf />
            </div>
            <Button
              aria-controls={isHelpOpen ? GRAPH_PATH_IDS.help : undefined}
              aria-expanded={isHelpOpen}
              className="h-10"
              onClick={(event) => onHelpToggle(event.currentTarget)}
              size="sm"
              type="button"
              variant="secondary"
            >
              <CircleHelp aria-hidden />
              {t("help.title")}
            </Button>
          </div>
        </div>
        <Button
          className="self-start sm:self-auto"
          onClick={onBack}
          type="button"
          variant="outline"
        >
          <UiIcon name="arrow-left" size={16} />
          {t("back")}
        </Button>
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">{t("lead")}</p>
    </header>
  );
}
