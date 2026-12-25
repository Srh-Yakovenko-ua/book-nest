"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { ChevronDown, ChevronRight, ChevronUp, Crown, Route } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type {
  GraphPersonRouteStep,
  GraphPersonRouteStepLink,
} from "../../model/workspace/graph-person-center-route";
import type { GraphPairTone } from "../../model/workspace/graph-person-semantics";
import type { GraphNeighborChip } from "./use-graph-neighbor-label";

import { toGraphNeighborRoleKey } from "../../model/workspace/graph-neighbor-role";
import { GraphPersonToneChip } from "./graph-person-relation-chip";
import { GRAPH_PERSON_TONES } from "./graph-person-tones";
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";

const CENTER_ROUTE = {
  arrow: "absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2",
  arrowStroke: 2.5,
  avatarRail: "flex w-8 shrink-0 flex-col items-center",
  card: "overflow-hidden rounded-xl border border-border bg-card",
  character: "flex w-full gap-2.5 rounded-lg px-1.5 text-left",
  content: "flex flex-col gap-1 border-t border-border p-1.5 pb-2.5",
  interactive:
    "min-h-11 cursor-pointer transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
  lineWidth: 2,
  link: "flex min-w-0 flex-col gap-1 py-1",
  pathSearch:
    "relative ml-1.5 h-auto self-start px-0 after:absolute after:inset-x-0 after:-inset-y-1 group-data-compact/panel:h-11 group-data-compact/panel:after:inset-y-0",
  trigger:
    "flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 py-2 text-left font-sans tracking-normal transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset data-[state=closed]:hover:bg-muted/60 data-[state=open]:bg-muted motion-reduce:transition-none",
} as const;

type GraphPersonCenterRouteProps = {
  onFindPath: () => void;
  onHoverCharacter?: (characterId: Nullable<string>) => void;
  onOpenCharacter: (characterId: string) => void;
  steps: readonly GraphPersonRouteStep[];
};

export function GraphPersonCenterRoute({
  onFindPath,
  onHoverCharacter,
  onOpenCharacter,
  steps,
}: GraphPersonCenterRouteProps) {
  const t = useTranslations("relationships.workspace.panel.person.route");
  const titleId = useId();
  const [isOpen, setOpen] = useState(steps.length <= 2);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const center = steps.find((step) => step.isRoot)?.node ?? null;

  return (
    <section aria-labelledby={titleId}>
      <Collapsible className={CENTER_ROUTE.card} onOpenChange={setOpen} open={isOpen}>
        <h3 className="flex font-sans">
          <CollapsibleTrigger
            className={CENTER_ROUTE.trigger}
            data-graph-path-origin={isOpen ? undefined : "details"}
          >
            <Route aria-hidden className="size-4.5 shrink-0 text-primary" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold break-words text-ink" id={titleId}>
                {t("title")}
              </span>
              {center === null ? null : (
                <span className="text-xs break-words text-muted-foreground">
                  {t("center", { name: center.displayName })}
                </span>
              )}
            </span>
            <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </CollapsibleTrigger>
        </h3>
        <CollapsibleContent className={CENTER_ROUTE.content}>
          <ol aria-labelledby={titleId} className="flex flex-col">
            {steps.map((step, index) => (
              <CenterRouteStep
                incoming={steps[index - 1]?.link?.semantics.tone ?? null}
                isSelected={index === 0}
                key={step.node.id}
                onHoverCharacter={onHoverCharacter}
                onOpenCharacter={onOpenCharacter}
                step={step}
              />
            ))}
          </ol>
          <Button
            className={CENTER_ROUTE.pathSearch}
            data-graph-path-origin="details"
            onClick={onFindPath}
            size="xs"
            type="button"
            variant="link"
          >
            <Route aria-hidden />
            {t("openPathSearch")}
          </Button>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

function CenterRouteCaption({ isRoot, isSelected }: { isRoot: boolean; isSelected: boolean }) {
  const t = useTranslations("relationships.workspace.panel.person");
  if (isRoot) {
    return (
      <span className="flex items-center gap-1 text-xs font-medium text-primary">
        <Crown aria-hidden className="size-3 shrink-0" />
        {t("root")}
      </span>
    );
  }
  if (!isSelected) return null;
  return <span className="text-xs text-muted-foreground">{t("route.selected")}</span>;
}

function CenterRouteLine({ tone }: { tone: GraphPairTone }) {
  const style = GRAPH_PERSON_TONES[tone];

  return (
    <svg aria-hidden className="absolute inset-0 size-full overflow-visible" focusable="false">
      <line
        className={style.line}
        strokeDasharray={style.dash}
        strokeWidth={CENTER_ROUTE.lineWidth}
        x1="50%"
        x2="50%"
        y1="0"
        y2="100%"
      />
    </svg>
  );
}

function CenterRouteLink({
  link,
  source,
}: {
  link: GraphPersonRouteStepLink;
  source: CharacterGraphNodeView;
}) {
  const t = useTranslations("relationships.workspace.panel.person.route.role");
  const locale = useLocale();
  const toNeighborLabel = useGraphNeighborLabel();
  const label = toNeighborLabel({
    other: link.target,
    roles: link.roles,
    semantics: link.semantics,
  });
  const roleByKey = new Map(
    link.roles.map((role) => [toGraphNeighborRoleKey(role), role] as const),
  );
  const names = { source: source.displayName, target: link.target.displayName };
  const hints = [
    ...new Set(label.chips.flatMap((chip) => (chip.hint === null ? [] : [chip.hint]))),
  ];

  function toRoleSentence(chip: GraphNeighborChip): string {
    const role = roleByKey.get(chip.key);
    if (chip.tone === "masked" || role?.kind === "hidden") return t("hidden", names);
    if (role === undefined || (role.direction === "selectedToOther" && role.manualLabel === null)) {
      return t("pair", { ...names, label: chip.label });
    }
    const roleText = chip.label.charAt(0).toLocaleLowerCase(locale) + chip.label.slice(1);
    return t("typed", { ...names, role: roleText });
  }

  return (
    <div className="flex gap-2.5 px-1.5">
      <span aria-hidden className="relative w-8 shrink-0">
        <CenterRouteLine tone={link.semantics.tone} />
        <ChevronDown
          className={cn(CENTER_ROUTE.arrow, GRAPH_PERSON_TONES[link.semantics.tone].iconColor)}
          strokeWidth={CENTER_ROUTE.arrowStroke}
        />
      </span>
      <div className={CENTER_ROUTE.link}>
        <span className="flex min-w-0 flex-wrap gap-1">
          {label.chips.map((chip) => {
            const sentence = toRoleSentence(chip);
            return (
              <Tooltip key={chip.key}>
                <TooltipTrigger asChild>
                  <span className="inline-flex max-w-full min-w-0">
                    <span aria-hidden className="inline-flex max-w-full min-w-0">
                      <GraphPersonToneChip label={chip.label} tone={chip.tone} />
                    </span>
                    <span className="sr-only">{sentence}</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{sentence}</TooltipContent>
              </Tooltip>
            );
          })}
        </span>
        {hints.map((hint) => (
          <span className="text-xs break-words text-muted-foreground" key={hint}>
            {hint}
          </span>
        ))}
      </div>
    </div>
  );
}

function CenterRouteStep({
  incoming,
  isSelected,
  onHoverCharacter,
  onOpenCharacter,
  step,
}: {
  incoming: Nullable<GraphPairTone>;
  isSelected: boolean;
  onHoverCharacter?: (characterId: Nullable<string>) => void;
  onOpenCharacter: (characterId: string) => void;
  step: GraphPersonRouteStep;
}) {
  const t = useTranslations("relationships.workspace.panel.person.route");
  const { isRoot, link, node } = step;
  const character = (
    <>
      <span className={CENTER_ROUTE.avatarRail}>
        <span className="relative h-1 w-full">
          {incoming === null ? null : <CenterRouteLine tone={incoming} />}
        </span>
        <Avatar className={cn(isRoot && "ring-2 ring-primary")}>
          {node.displayMedia === null ? null : (
            <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
          )}
          <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <span className="relative w-full flex-1">
          {link === null ? null : <CenterRouteLine tone={link.semantics.tone} />}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center py-1">
        <span className="text-sm font-medium break-words text-foreground">{node.displayName}</span>
        <CenterRouteCaption isRoot={isRoot} isSelected={isSelected} />
      </span>
    </>
  );

  return (
    <li className="flex flex-col">
      {isSelected ? (
        <div className={CENTER_ROUTE.character}>{character}</div>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              aria-label={t(isRoot ? "selectRoot" : "selectCharacter", { name: node.displayName })}
              className={cn(CENTER_ROUTE.character, CENTER_ROUTE.interactive)}
              onBlur={() => onHoverCharacter?.(null)}
              onClick={() => onOpenCharacter(node.id)}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) onHoverCharacter?.(node.id);
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onHoverCharacter?.(node.id);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") onHoverCharacter?.(null);
              }}
              type="button"
            >
              {character}
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 self-center text-muted-foreground"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent>{t(isRoot ? "action.root" : "action.character")}</TooltipContent>
        </Tooltip>
      )}
      {link === null ? null : <CenterRouteLink link={link} source={node} />}
    </li>
  );
}
