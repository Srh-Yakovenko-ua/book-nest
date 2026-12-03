"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";

import { GENEALOGY_SEARCH } from "../../model/workspace/graph-genealogy-navigation";
import { toGraphPersonCenterRoles } from "../../model/workspace/graph-person-center-roles";
import { toGraphPersonMapSearchResults } from "../../model/workspace/graph-person-map-search";
import { GraphPersonToneChip } from "./graph-person-relation-chip";
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";

const MAP_SEARCH_PANEL = {
  list: "max-h-80",
  place: "text-xs text-muted-foreground",
} as const;

export type GraphPersonMapSearchMap = Pick<
  GraphWorkspacePresentation,
  "characters" | "connections" | "edges"
> & {
  rootId: string;
  selectedId: Nullable<string>;
};

type MapSearchPlaceInput = {
  hop: Nullable<number>;
  id: string;
  isRoot: boolean;
  node: CharacterGraphNodeView;
};

export function GraphPersonMapSearchPanel({
  describedBy,
  label,
  map,
  onPick,
}: {
  describedBy?: string;
  label: string;
  map: GraphPersonMapSearchMap;
  onPick: (characterId: string) => void;
}) {
  const t = useTranslations("relationships.workspace.mapSearch");
  const tPerson = useTranslations("relationships.workspace.panel.person");
  const tWorkspace = useTranslations("relationships.workspace");
  const toNeighborLabel = useGraphNeighborLabel();
  const [query, setQuery] = useState("");
  const centerRoles = toGraphPersonCenterRoles(map);
  const results = toGraphPersonMapSearchResults({
    candidates: [...map.characters.values()].map((character) => ({
      hop: character.hop,
      id: character.node.id,
      isRoot: character.isRoot,
      name: character.node.displayName,
      node: character.node,
    })),
    query,
  });

  function toPlace({ hop, id, isRoot, node }: MapSearchPlaceInput) {
    if (isRoot) return <span className={MAP_SEARCH_PANEL.place}>{tPerson("root")}</span>;
    if (hop === null) return null;
    if (hop > 1) {
      return (
        <span className={MAP_SEARCH_PANEL.place}>
          {tWorkspace("centerDistance", { count: hop - 1 })}
        </span>
      );
    }
    const center = centerRoles.get(id);
    if (center === undefined) {
      return (
        <span className={MAP_SEARCH_PANEL.place}>{tWorkspace("centerDistance", { count: 0 })}</span>
      );
    }
    const { chips } = toNeighborLabel({ other: node, ...center });
    return (
      <span className="flex min-w-0 flex-wrap gap-1">
        {chips.map((chip) => (
          <GraphPersonToneChip key={chip.key} label={chip.label} tone={chip.tone} />
        ))}
      </span>
    );
  }

  return (
    <Command label={label} shouldFilter={false}>
      <CommandInput
        aria-describedby={describedBy}
        maxLength={GENEALOGY_SEARCH.maxQueryLength}
        onValueChange={setQuery}
        placeholder={t("placeholder")}
        value={query}
      />
      <CommandList className={MAP_SEARCH_PANEL.list} label={t("results")}>
        <CommandEmpty className="flex flex-col items-center gap-2 px-4">
          <span className="grid size-11 place-items-center rounded-full bg-muted text-icon">
            <SearchX aria-hidden className="size-5.5" />
          </span>
          <p className="font-sans text-sm font-semibold text-ink">{t("noMatch.title")}</p>
          <p className="text-xs text-muted-foreground">{t("noMatch.text")}</p>
        </CommandEmpty>
        {results.map(({ hop, id, isRoot, name, node }) => {
          const isSelected = id === map.selectedId;
          return (
            <CommandItem
              aria-current={isSelected ? "true" : undefined}
              className="min-h-11 cursor-pointer gap-3"
              data-checked={isSelected}
              key={id}
              onSelect={() => onPick(id)}
              value={id}
            >
              <Avatar className="size-8 shrink-0">
                {node.displayMedia === null ? null : (
                  <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.thumb} />
                )}
                <AvatarFallback className="font-heading text-sm">
                  {name.trim().charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-medium break-words text-foreground">{name}</span>
                {toPlace({ hop, id, isRoot, node })}
              </span>
            </CommandItem>
          );
        })}
      </CommandList>
      <p className="sr-only" role="status">
        {results.length === 0 ? t("noMatch.text") : ""}
      </p>
    </Command>
  );
}
