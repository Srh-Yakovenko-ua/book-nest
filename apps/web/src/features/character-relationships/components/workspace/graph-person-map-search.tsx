"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";

import { GENEALOGY_SEARCH } from "../../model/workspace/graph-genealogy-navigation";
import { toGraphPersonMapSearchResults } from "../../model/workspace/graph-person-map-search";

const MAP_SEARCH = {
  dialog: "top-24 translate-y-0 gap-0 overflow-hidden p-0",
  list: "max-h-80",
  popover: "w-80 p-0",
  trigger: "h-10 shrink-0",
} as const;

type GraphPersonMapSearchSource = {
  characters: GraphWorkspacePresentation["characters"];
  onSelect: (characterId: string) => void;
};

type MapSearchPick = GraphPersonMapSearchSource & {
  event: Event;
  picked: RefObject<Nullable<string>>;
  returnFocus: RefObject<Nullable<HTMLElement>>;
};

export function GraphPersonMapSearchDialog({
  characters,
  onOpenChange,
  onSelect,
  open,
  returnFocus,
}: GraphPersonMapSearchSource & {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocus: RefObject<Nullable<HTMLElement>>;
}) {
  const t = useTranslations("relationships.workspace.mapSearch");
  const picked = useRef<Nullable<string>>(null);

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className={MAP_SEARCH.dialog}
        onCloseAutoFocus={(event) => {
          if (settlePick({ characters, event, onSelect, picked, returnFocus })) return;
          event.preventDefault();
          returnFocus.current?.focus();
        }}
        onOpenAutoFocus={() => undefined}
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">{t("trigger")}</DialogTitle>
        <DialogDescription className="sr-only">{t("description")}</DialogDescription>
        <MapSearchPanel
          characters={characters}
          onPick={(characterId) => {
            picked.current = characterId;
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function GraphPersonMapSearchPopover({ characters, onSelect }: GraphPersonMapSearchSource) {
  const t = useTranslations("relationships.workspace.mapSearch");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picked = useRef<Nullable<string>>(null);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <Button className={MAP_SEARCH.trigger} ref={trigger} type="button" variant="secondary">
          <Search aria-hidden className="size-4" />
          {t("trigger")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={MAP_SEARCH.popover}
        onCloseAutoFocus={(event) => {
          settlePick({ characters, event, onSelect, picked, returnFocus: trigger });
        }}
      >
        <MapSearchPanel
          characters={characters}
          onPick={(characterId) => {
            picked.current = characterId;
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function MapSearchPanel({
  characters,
  onPick,
}: {
  characters: GraphWorkspacePresentation["characters"];
  onPick: (characterId: string) => void;
}) {
  const t = useTranslations("relationships.workspace.mapSearch");
  const tPerson = useTranslations("relationships.workspace.panel.person");
  const [query, setQuery] = useState("");
  const results = toGraphPersonMapSearchResults({
    candidates: [...characters.values()].map((character) => ({
      hop: character.hop,
      id: character.node.id,
      isRoot: character.isRoot,
      name: character.node.displayName,
      node: character.node,
    })),
    query,
  });

  function toPlace({ hop, isRoot }: { hop: Nullable<number>; isRoot: boolean }) {
    if (isRoot) return tPerson("root");
    return hop === null ? null : tPerson("hops", { count: hop });
  }

  return (
    <Command label={t("label")} shouldFilter={false}>
      <CommandInput
        maxLength={GENEALOGY_SEARCH.maxQueryLength}
        onValueChange={setQuery}
        placeholder={t("placeholder")}
        value={query}
      />
      <CommandList className={MAP_SEARCH.list} label={t("results")}>
        <CommandEmpty>{t("empty")}</CommandEmpty>
        {results.map(({ hop, id, isRoot, name, node }) => (
          <CommandItem
            className="min-h-11 cursor-pointer gap-3"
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
            <span className="flex min-w-0 flex-col">
              <span className="font-medium break-words text-foreground">{name}</span>
              <span className="text-xs text-muted-foreground">{toPlace({ hop, isRoot })}</span>
            </span>
          </CommandItem>
        ))}
      </CommandList>
      <p className="sr-only" role="status">
        {results.length === 0 ? t("empty") : ""}
      </p>
    </Command>
  );
}

function settlePick({ characters, event, onSelect, picked, returnFocus }: MapSearchPick): boolean {
  const characterId = picked.current;
  picked.current = null;
  if (characterId === null || !characters.has(characterId)) return false;
  event.preventDefault();
  returnFocus.current?.focus();
  onSelect(characterId);
  return true;
}
