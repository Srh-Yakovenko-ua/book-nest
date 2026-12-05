"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ComponentProps, RefObject } from "react";

import { Command as CommandPrimitive, useCommandState } from "cmdk";
import { EyeOff, Search, UsersRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";

import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { InputGroup, InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";

import { NETWORK_SEARCH, searchNetwork } from "../../model/workspace/graph-network-search";

const SEARCH_FIELD = {
  combobox: {
    collapsed: {
      "aria-activedescendant": undefined,
      "aria-controls": undefined,
      "aria-expanded": false,
    },
    expanded: { "aria-expanded": true },
  },
  openKeys: new Set(["ArrowDown", "ArrowUp"]),
  selectedOption: '[role="option"][aria-selected="true"]',
} as const;

export type GraphNetworkSearchProps = {
  blockedBuckets: readonly NetworkBucket[];
  blockedGroupOf: (characterId: string) => Nullable<string>;
  blockedNodes: readonly CharacterGraphNodeView[];
  index: NetworkIndex;
  inputRef: RefObject<Nullable<HTMLInputElement>>;
  isPartial: boolean;
  labelOf: (bucket: NetworkBucket) => string;
  onPickBlocked: (node: CharacterGraphNodeView) => void;
  onPickBlockedGroup: (bucket: NetworkBucket) => void;
  onPickCharacter: (characterId: string) => void;
  onPickGroup: (bucketId: string) => void;
};

export function GraphNetworkSearch({
  blockedBuckets,
  blockedGroupOf,
  blockedNodes,
  index,
  inputRef,
  isPartial,
  labelOf,
  onPickBlocked,
  onPickBlockedGroup,
  onPickCharacter,
  onPickGroup,
}: GraphNetworkSearchProps) {
  const t = useTranslations("relationships.workspace.networkSearch");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const field = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hasQuery = query.trim().length > 0;
  const found =
    open && hasQuery
      ? searchNetwork({
          blockedBuckets,
          blockedNodes,
          index,
          labelOf,
          limit: NETWORK_SEARCH.limit + 1,
          query,
        })
      : [];
  const results = found.slice(0, NETWORK_SEARCH.limit);
  const isCut = found.length > NETWORK_SEARCH.limit;
  const groups = results.flatMap((result) => (result.kind === "group" ? [result] : []));
  const characters = results.flatMap((result) => (result.kind === "character" ? [result] : []));
  const blockedGroups = results.flatMap((result) =>
    result.kind === "blockedGroup" ? [result] : [],
  );
  const blocked = results.flatMap((result) => (result.kind === "blocked" ? [result] : []));
  const hasBlocked = blockedGroups.length > 0 || blocked.length > 0;

  function changeOpen(next: boolean) {
    if (next === open) return;
    setOpen(next);
  }

  function pick(choose: () => void) {
    setQuery("");
    changeOpen(false);
    choose();
  }

  function clear() {
    setQuery("");
    inputRef.current?.focus();
  }

  function groupOf(bucketId: string): Nullable<string> {
    const bucket = index.bucketById.get(bucketId);
    return bucket === undefined ? null : labelOf(bucket);
  }

  return (
    <CommandPrimitive
      className="min-w-0 flex-1 basis-48 @3xl/workspace:w-80 @3xl/workspace:flex-none @3xl/workspace:basis-auto"
      label={t("label")}
      shouldFilter={false}
    >
      <Popover onOpenChange={changeOpen} open={open}>
        <PopoverAnchor asChild>
          <InputGroup className="h-10 rounded-full bg-card" ref={field}>
            <InputGroupAddon>
              <Search aria-hidden />
            </InputGroupAddon>
            <CommandPrimitive.Input
              asChild
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
              data-slot="input-group-control"
              onClick={() => changeOpen(true)}
              onKeyDown={(event) => {
                if (SEARCH_FIELD.openKeys.has(event.key)) changeOpen(true);
              }}
              onValueChange={(next) => {
                setQuery(next);
                changeOpen(true);
              }}
              placeholder={t("placeholder")}
              ref={inputRef}
              value={query}
            >
              <SearchFieldInput listRef={list} open={open} />
            </CommandPrimitive.Input>
            {query === "" ? null : (
              <InputGroupAddon align="inline-end">
                <InputGroupButton aria-label={t("clear")} onClick={clear} size="icon-xs">
                  <X aria-hidden />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) min-w-72 p-0"
          onInteractOutside={(event) => {
            const { target } = event.detail.originalEvent;
            if (target instanceof Node && field.current?.contains(target)) event.preventDefault();
          }}
          onMouseDown={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => event.preventDefault()}
          sideOffset={6}
        >
          {hasQuery ? null : <p className="px-3 py-3 text-sm text-muted-foreground">{t("hint")}</p>}
          <CommandList className="max-h-80" label={t("listLabel")} ref={list}>
            {hasQuery ? (
              <CommandEmpty className="flex flex-col gap-1 px-3 py-4 text-left text-sm">
                <span className="font-medium">{t("empty")}</span>
                <span className="text-muted-foreground">{t("emptyHint")}</span>
                {isPartial ? (
                  <span className="text-muted-foreground">{t("partialHint")}</span>
                ) : null}
              </CommandEmpty>
            ) : null}
            {groups.length === 0 ? null : (
              <CommandGroup heading={t("groups")}>
                {groups.map(({ bucket }) => (
                  <CommandItem
                    className="cursor-pointer"
                    key={bucket.id}
                    onSelect={() => pick(() => onPickGroup(bucket.id))}
                    value={bucket.id}
                  >
                    <GroupMark />
                    <ResultText
                      meta={t("groupMeta", { count: bucket.memberIds.length })}
                      name={labelOf(bucket)}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {characters.length === 0 ? null : (
              <CommandGroup heading={t("characters")}>
                {characters.map(({ bucketId, node }) => {
                  const group = groupOf(bucketId);
                  return (
                    <CommandItem
                      className="cursor-pointer"
                      key={node.id}
                      onSelect={() => pick(() => onPickCharacter(node.id))}
                      value={node.id}
                    >
                      <ResultAvatar node={node} />
                      <ResultText
                        meta={
                          group === null ? t("characterMeta") : t("characterInGroupMeta", { group })
                        }
                        name={node.displayName}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {hasBlocked ? (
              <CommandGroup heading={t("blocked")}>
                {blockedGroups.map(({ bucket }) => (
                  <CommandItem
                    className="cursor-pointer"
                    key={bucket.id}
                    onSelect={() => pick(() => onPickBlockedGroup(bucket))}
                    value={bucket.id}
                  >
                    <GroupMark className="opacity-60" />
                    <ResultText meta={t("blockedGroupMeta")} name={labelOf(bucket)} />
                    <EyeOff aria-hidden className="size-4 text-muted-foreground" />
                  </CommandItem>
                ))}
                {blocked.map(({ node }) => {
                  const group = blockedGroupOf(node.id);
                  return (
                    <CommandItem
                      className="cursor-pointer"
                      key={node.id}
                      onSelect={() => pick(() => onPickBlocked(node))}
                      value={node.id}
                    >
                      <ResultAvatar className="opacity-60" node={node} />
                      <ResultText
                        meta={
                          group === null ? t("blockedMeta") : t("blockedInGroupMeta", { group })
                        }
                        name={node.displayName}
                      />
                      <EyeOff aria-hidden className="size-4 text-muted-foreground" />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
          </CommandList>
          {isCut ? (
            <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
              {t("refine", { count: NETWORK_SEARCH.limit })}
            </p>
          ) : null}
        </PopoverContent>
      </Popover>
      <p className="sr-only" role="status">
        {open && hasQuery ? t("found", { count: results.length }) : ""}
        {open && hasQuery && isPartial && results.length === 0 ? ` ${t("partialHint")}` : ""}
        {isCut ? ` ${t("refine", { count: NETWORK_SEARCH.limit })}` : ""}
      </p>
    </CommandPrimitive>
  );
}

function GroupMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-icon",
        className,
      )}
    >
      <UsersRound className="size-3.5" />
    </span>
  );
}

function ResultAvatar({ className, node }: { className?: string; node: CharacterGraphNodeView }) {
  return (
    <Avatar aria-hidden className={className} size="sm">
      {node.displayMedia === null ? null : (
        <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
      )}
      <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

function ResultText({ meta, name }: { meta: string; name: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <TruncatedText text={name} />
      <TruncatedText className="text-xs text-muted-foreground" text={meta} />
    </span>
  );
}

function SearchFieldInput({
  listRef,
  open,
  ...props
}: ComponentProps<"input"> & { listRef: RefObject<Nullable<HTMLDivElement>>; open: boolean }) {
  const highlightedValue = useCommandState((state) => state.value);
  const [highlightedOptionId, setHighlightedOptionId] = useState<string | undefined>(undefined);

  useLayoutEffect(() => {
    setHighlightedOptionId(listRef.current?.querySelector(SEARCH_FIELD.selectedOption)?.id);
  }, [highlightedValue, listRef, open]);

  const combobox = open
    ? { ...SEARCH_FIELD.combobox.expanded, "aria-activedescendant": highlightedOptionId }
    : SEARCH_FIELD.combobox.collapsed;

  return <input {...props} {...combobox} />;
}
