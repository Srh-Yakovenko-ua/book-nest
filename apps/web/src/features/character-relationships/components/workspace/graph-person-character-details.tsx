"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import {
  ChevronRight,
  CircleAlert,
  Crown,
  GitFork,
  Info,
  Route,
  UserRound,
  Users,
  Waypoints,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getCharacterDetailsPath } from "@/features/characters";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type {
  GraphCharacterReach,
  GraphPairSemantics,
} from "../../model/workspace/graph-person-semantics";

import { GraphPersonToneChip } from "./graph-person-relation-chip";
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";

const PERSON_DETAILS = {
  countNotes: ["multiple", "primary", "focus"],
  countTerms: ["characters", "pairs", "relationships"],
  nearestPreview: 3,
} as const;

export type GraphPersonNearestItem = {
  connectionId: string;
  other: CharacterGraphNodeView;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
};

type GraphPersonBranchAction = { count: number; expanded: boolean; onToggle: () => void };

type GraphPersonCharacterDetailsProps = {
  bookId: string;
  branch: Nullable<GraphPersonBranchAction>;
  children?: ReactNode;
  counterText: Nullable<string>;
  hop: Nullable<number>;
  isPartial: boolean;
  isRoot: boolean;
  mapCharacters: number;
  nearest: readonly GraphPersonNearestItem[];
  node: CharacterGraphNodeView;
  onFindPath: () => void;
  onMakeCenter: Nullable<() => void>;
  onOpenConnection: (connectionId: string) => void;
  reach: GraphCharacterReach;
};

export function GraphPersonCharacterDetails({
  bookId,
  branch,
  children,
  counterText,
  hop,
  isPartial,
  isRoot,
  mapCharacters,
  nearest,
  node,
  onFindPath,
  onMakeCenter,
  onOpenConnection,
  reach,
}: GraphPersonCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.panel.character");
  const tPerson = useTranslations("relationships.workspace.panel.person");
  const tImportance = useTranslations("characters.importance");
  const nearestId = useId();
  const listId = useId();
  const collapsedId = useId();
  const [showAll, setShowAll] = useState(false);
  const toNeighborLabel = useGraphNeighborLabel();
  const visible = showAll ? nearest : nearest.slice(0, PERSON_DETAILS.nearestPreview);
  const canExpand = nearest.length > PERSON_DETAILS.nearestPreview;

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar
          className={cn(
            "size-14 shrink-0 border-2 border-card",
            isRoot ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "ring-1 ring-border",
          )}
        >
          {node.displayMedia === null ? null : (
            <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.card} />
          )}
          <AvatarFallback className="font-heading text-2xl">
            {node.displayName.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 className="flex min-w-0">
            <TruncatedText
              className="font-heading text-xl leading-tight font-semibold break-words text-ink"
              lines={2}
              text={node.displayName}
            />
          </h3>
          {isRoot || hop === null ? null : (
            <p className="text-sm text-muted-foreground">{tPerson("hops", { count: hop })}</p>
          )}
          <div className="flex flex-wrap gap-1">
            {isRoot ? (
              <Badge variant="primary">
                <Crown aria-hidden className="size-3" />
                {tPerson("root")}
              </Badge>
            ) : null}
            {node.importance === null || node.importance === "not_specified" ? null : (
              <Badge variant="outline">
                {tPerson("importance", { label: tImportance(node.importance) })}
              </Badge>
            )}
            {node.isFavorite ? (
              <Badge variant="outline">
                <UiIcon className="text-favorite" name="heart-fill" size={12} />
                {t("favorite")}
              </Badge>
            ) : null}
          </div>
        </div>
      </div>
      <section aria-label={tPerson("stats.label")} className="relative">
        <dl className="grid grid-cols-3 gap-y-1 divide-x divide-border rounded-xl border border-border bg-muted/40 py-2">
          <StatTile
            count={reach.neighbors}
            icon={Users}
            label={tPerson("stats.neighbors", { count: reach.neighbors })}
          />
          <StatTile
            count={reach.relationships}
            icon={Waypoints}
            label={tPerson("stats.relationships", { count: reach.relationships })}
          />
          <StatTile
            count={mapCharacters}
            icon={UserRound}
            label={tPerson("stats.characters", { count: mapCharacters })}
          />
        </dl>
        <Popover>
          <PopoverTrigger asChild>
            <button
              aria-label={tPerson(isPartial ? "stats.aboutPartial" : "stats.about")}
              className={cn(
                "absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-full outline-none after:absolute after:-inset-2.5 after:rounded-full hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                isPartial ? "text-warning" : "text-muted-foreground",
              )}
              type="button"
            >
              {isPartial ? (
                <CircleAlert aria-hidden className="size-3.5" />
              ) : (
                <Info aria-hidden className="size-3.5" />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            aria-label={tPerson(isPartial ? "stats.aboutPartial" : "stats.about")}
            className="flex w-72 flex-col gap-3 text-sm text-muted-foreground"
          >
            <div className="flex flex-col gap-1">
              <p className="font-semibold text-ink">{tPerson("stats.about")}</p>
              {counterText === null ? null : (
                <p className="font-medium text-primary">{counterText}</p>
              )}
              {isPartial ? <p className="text-foreground">{tPerson("stats.partial")}</p> : null}
            </div>
            <dl className="flex flex-col gap-2">
              {PERSON_DETAILS.countTerms.map((term) => (
                <div key={term}>
                  <dt className="font-medium text-foreground">
                    {tPerson(`stats.explain.${term}.term`)}
                  </dt>
                  <dd>{tPerson(`stats.explain.${term}.text`)}</dd>
                </div>
              ))}
            </dl>
            <ul className="flex flex-col gap-1 border-t border-border pt-2">
              {PERSON_DETAILS.countNotes.map((note) => (
                <li key={note}>{tPerson(`stats.explain.${note}`)}</li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      </section>
      {branch === null || branch.expanded ? null : (
        <section
          aria-labelledby={collapsedId}
          className="flex gap-2.5 rounded-xl border border-border bg-muted/40 p-3"
        >
          <GitFork aria-hidden className="mt-0.5 size-4 shrink-0 text-icon" />
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <h4 className="font-semibold text-ink" id={collapsedId}>
              {t("collapsedTitle")}
            </h4>
            {branch.count === 0 ? null : (
              <p className="text-foreground">{t("collapsedHidden", { count: branch.count })}</p>
            )}
            <p className="text-muted-foreground">{t("branchNote")}</p>
          </div>
        </section>
      )}
      <div className="flex flex-col gap-2">
        {onMakeCenter === null ? null : (
          <Button className="w-full" onClick={onMakeCenter} type="button">
            <Crown aria-hidden />
            {tPerson("makeCenter")}
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            className="w-full"
            data-graph-path-origin="details"
            onClick={onFindPath}
            type="button"
            variant={onMakeCenter === null ? "default" : "outline"}
          >
            <Route aria-hidden />
            {tPerson("findPath")}
          </Button>
          <Button asChild className="w-full" variant="outline">
            <Link href={getCharacterDetailsPath({ bookId, characterId: node.id })}>
              <UserRound aria-hidden />
              {tPerson("profile")}
            </Link>
          </Button>
        </div>
        {branch === null ? null : (
          <Button
            className="w-full"
            onClick={branch.onToggle}
            type="button"
            variant={branch.expanded ? "ghost" : "secondary"}
          >
            <UiIcon name={branch.expanded ? "minus" : "plus"} size={14} />
            {t(branch.expanded ? "collapse" : "expand")}
          </Button>
        )}
      </div>
      {children}
      <section aria-labelledby={nearestId} className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-heading text-base font-semibold text-ink" id={nearestId}>
            {tPerson("nearest")}
          </h3>
          {canExpand ? (
            <Button
              aria-controls={listId}
              aria-expanded={showAll}
              onClick={() => setShowAll((current) => !current)}
              size="sm"
              type="button"
              variant="link"
            >
              {showAll ? tPerson("nearestLess") : tPerson("nearestAll", { count: nearest.length })}
            </Button>
          ) : null}
        </div>
        {nearest.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noConnections")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5" id={listId}>
            {visible.map((item) => {
              const neighborLabel = toNeighborLabel(item);
              return (
                <li key={item.connectionId}>
                  <button
                    aria-label={tPerson("openPair", {
                      label: neighborLabel.spokenLabel,
                      name: item.other.displayName,
                    })}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
                    onClick={() => onOpenConnection(item.connectionId)}
                    type="button"
                  >
                    <Avatar size="sm">
                      {item.other.displayMedia === null ? null : (
                        <AvatarImage alt="" src={item.other.displayMedia.urls.thumb} />
                      )}
                      <AvatarFallback>
                        {item.other.displayName.trim().charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate text-sm font-medium">{item.other.displayName}</span>
                      <span className="flex min-w-0 flex-wrap gap-1">
                        {neighborLabel.chips.map((chip) => (
                          <GraphPersonToneChip
                            key={chip.label}
                            label={chip.label}
                            tone={chip.tone}
                          />
                        ))}
                      </span>
                      {neighborLabel.hint === null ? null : (
                        <span className="text-xs break-words text-muted-foreground">
                          {neighborLabel.hint}
                        </span>
                      )}
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function StatTile({
  count,
  icon: Icon,
  label,
}: {
  count: number;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <div className="row-span-3 grid grid-rows-subgrid justify-items-center px-1 text-center">
      <dt className="row-start-3 self-start text-xs leading-tight text-muted-foreground">
        {label}
      </dt>
      <dd className="row-span-2 row-start-1 grid grid-rows-subgrid justify-items-center font-heading text-lg leading-none font-semibold text-ink tabular-nums">
        <Icon aria-hidden className="size-4 text-icon" />
        <span>{count}</span>
      </dd>
    </div>
  );
}
