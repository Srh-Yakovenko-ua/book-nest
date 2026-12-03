"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { ChevronDown, Eye, House, Scan } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import type { GraphGenealogyBranch } from "./graph-genealogy-branches";

import { GraphGenealogyBranchDot } from "./graph-genealogy-branch-dot";
import { GraphGenealogySearch } from "./graph-genealogy-search";

export type GraphGenealogyBarProps = {
  activeBranchId: Nullable<string>;
  branches: readonly GraphGenealogyBranch[];
  branchesTriggerId: string;
  characters: readonly CharacterGraphNodeView[];
  compact: boolean;
  hiddenCount: number;
  hiddenIds: ReadonlySet<string>;
  linkTypes: ReactNode;
  more: ReactNode;
  onBranch: (branchId: Nullable<string>) => void;
  onClearBranch: () => void;
  onFind: (characterId: string) => void;
  onFrameBranch: (branchId: string) => void;
  onShowHidden: () => void;
};

export function GraphGenealogyBar({
  activeBranchId,
  branches,
  branchesTriggerId,
  characters,
  compact,
  hiddenCount,
  hiddenIds,
  linkTypes,
  more,
  onBranch,
  onClearBranch,
  onFind,
  onFrameBranch,
  onShowHidden,
}: GraphGenealogyBarProps) {
  const t = useTranslations("relationships.workspace.genealogy.bar");
  const houses = branches.filter((branch) => branch.kind === "house");
  const families = branches.filter((branch) => branch.kind === "family");
  const active = branches.find((branch) => branch.id === activeBranchId) ?? null;
  const highlightLabel = t(families.length === 0 ? "highlight" : "highlightWithFamilies");

  return (
    <>
      <GraphGenealogySearch
        characters={characters}
        compact={compact}
        hiddenIds={hiddenIds}
        onFind={onFind}
      />
      {branches.length === 0 ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={compact ? highlightLabel : undefined}
              className={cn("h-10 min-w-0", compact ? "max-w-40" : "max-w-72")}
              id={branchesTriggerId}
              type="button"
              variant="outline"
            >
              <House aria-hidden className="size-4" />
              <span className="truncate">{compact ? t("highlightShort") : highlightLabel}</span>
              <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            {houses.length === 0 ? null : (
              <DropdownMenuRadioGroup onValueChange={onBranch} value={activeBranchId ?? ""}>
                <DropdownMenuLabel>{t("houses")}</DropdownMenuLabel>
                {houses.map((branch) => (
                  <BranchItem branch={branch} key={branch.id} />
                ))}
              </DropdownMenuRadioGroup>
            )}
            {families.length === 0 ? null : (
              <>
                {houses.length === 0 ? null : <DropdownMenuSeparator />}
                <DropdownMenuRadioGroup onValueChange={onBranch} value={activeBranchId ?? ""}>
                  <DropdownMenuLabel>{t("families")}</DropdownMenuLabel>
                  {families.map((branch) => (
                    <BranchItem branch={branch} key={branch.id} />
                  ))}
                </DropdownMenuRadioGroup>
              </>
            )}
            {active === null ? null : (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onBranch(null)}>
                  {t("clearHighlight")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <p className="sr-only" role="status">
        {active === null
          ? ""
          : t("activeStatus", { count: active.memberIds.length, name: active.label })}
      </p>
      {linkTypes}
      {more}
      {active === null && hiddenCount === 0 ? null : (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          {active === null ? null : (
            <div className="flex h-10 max-w-full min-w-0 items-center gap-2 rounded-full border border-border bg-card pr-1 pl-3 text-sm">
              <GraphGenealogyBranchDot tone={active.tone} />
              <span className="truncate">
                {t("activeChip", { count: active.memberIds.length, name: active.label })}
              </span>
              <Button
                aria-label={t("clearActive", { name: active.label })}
                className="shrink-0"
                onClick={onClearBranch}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <UiIcon name="x" size={14} />
              </Button>
            </div>
          )}
          {hiddenCount === 0 ? null : (
            <Button
              aria-label={t("showHiddenLabel", { count: hiddenCount })}
              className="h-10"
              onClick={onShowHidden}
              type="button"
              variant="outline"
            >
              <Eye aria-hidden className="size-4" />
              {t("showHidden")}
              <Badge aria-hidden className="ml-0.5">
                {hiddenCount}
              </Badge>
            </Button>
          )}
          {active === null || active.memberIds.length === 0 ? null : (
            <Button
              className="h-10 max-sm:w-10 max-sm:px-0"
              onClick={() => onFrameBranch(active.id)}
              type="button"
              variant="outline"
            >
              <Scan aria-hidden className="size-4" />
              <span className="max-sm:sr-only">{t("frame")}</span>
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function BranchItem({ branch }: { branch: GraphGenealogyBranch }) {
  const t = useTranslations("relationships.workspace.genealogy.bar");

  return (
    <DropdownMenuRadioItem value={branch.id}>
      <GraphGenealogyBranchDot tone={branch.tone} />
      <span className="min-w-0 flex-1 truncate">{branch.label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {t("members", { count: branch.memberIds.length })}
      </span>
    </DropdownMenuRadioItem>
  );
}
