"use client";

import type { CharacterGraphNodeView } from "@app/shared";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { searchGenealogyCharacters } from "../../model/workspace/graph-genealogy-navigation";

type GraphGenealogySearchProps = {
  characters: readonly CharacterGraphNodeView[];
  compact: boolean;
  hiddenIds: ReadonlySet<string>;
  onFind: (characterId: string) => void;
};

export function GraphGenealogySearch({
  characters,
  compact,
  hiddenIds,
  onFind,
}: GraphGenealogySearchProps) {
  const t = useTranslations("relationships.workspace.genealogy.search");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const picked = useRef(false);
  const matches = searchGenealogyCharacters({ nodes: characters, query });

  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
      open={open}
    >
      <PopoverTrigger asChild>
        {compact ? (
          <Button
            aria-label={t("trigger")}
            className={cn("size-10", FIELD_TRIGGER_BORDER)}
            size="icon"
            type="button"
            variant="outline"
          >
            <Search aria-hidden className="size-4" />
          </Button>
        ) : (
          <Button
            className={cn("h-11 w-full justify-start sm:h-10 sm:w-52", FIELD_TRIGGER_BORDER)}
            type="button"
            variant="outline"
          >
            <Search aria-hidden className="size-4" />
            <span className="truncate text-muted-foreground">{t("trigger")}</span>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 p-0"
        onCloseAutoFocus={(event) => {
          if (!picked.current) return;
          picked.current = false;
          event.preventDefault();
        }}
      >
        <Command label={t("label")} shouldFilter={false}>
          <CommandInput onValueChange={setQuery} placeholder={t("placeholder")} value={query} />
          {query.trim().length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              {t("hint", { count: characters.length })}
            </p>
          ) : null}
          <p className="sr-only" role="status">
            {query.trim().length === 0 ? "" : t("found", { count: matches.length })}
          </p>
          <CommandList label={t("listLabel")}>
            {query.trim().length === 0 ? null : (
              <CommandEmpty className="flex flex-col gap-1 px-3 py-4 text-left text-sm">
                <span className="font-medium">{t("empty")}</span>
                <span className="text-muted-foreground">{t("emptyHint")}</span>
              </CommandEmpty>
            )}
            {matches.length === 0 ? null : (
              <CommandGroup heading={t("results")}>
                {matches.map((node) => {
                  const isHidden = hiddenIds.has(node.id);
                  return (
                    <CommandItem
                      className="cursor-pointer"
                      key={node.id}
                      onSelect={() => {
                        picked.current = true;
                        onFind(node.id);
                        setOpen(false);
                        setQuery("");
                      }}
                      value={node.id}
                    >
                      <Avatar size="sm">
                        {node.displayMedia === null ? null : (
                          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
                        )}
                        <AvatarFallback>
                          {node.displayName.trim().charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="line-clamp-2">{node.displayName}</span>
                        {isHidden ? (
                          <span className="text-xs text-muted-foreground">{t("collapsed")}</span>
                        ) : null}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
