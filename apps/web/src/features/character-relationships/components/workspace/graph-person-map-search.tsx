"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ComponentProps, RefObject } from "react";

import { ChevronDown, LocateFixed, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { GraphMapSearchCopy, GraphPersonMapSearchMap } from "./graph-person-map-search-panel";

import { GraphPersonMapSearchPanel } from "./graph-person-map-search-panel";
import { GraphToolbarPickedValue, GraphToolbarPickIcon } from "./graph-toolbar-picked-value";

const MAP_SEARCH = {
  clear:
    "absolute inset-y-0 right-0.5 my-auto size-11 text-muted-foreground sm:right-1.5 sm:size-7",
  collisionPadding: 16,
  dialog: "top-24 translate-y-0 gap-0 overflow-hidden p-0",
  field: {
    block: "relative min-w-0 flex-1",
    inline: "relative w-50 max-w-85 min-w-0 grow basis-50",
  },
  header: "gap-1 px-3 pt-3",
  popover: "w-90 max-w-(--radix-popover-content-available-width) gap-0 p-0",
  trigger: "h-11 w-full justify-between gap-2 px-3 py-0 font-normal sm:h-10",
  triggerWithClear: "pr-12 sm:pr-10",
} as const;

export type GraphPersonMapSearchSource = {
  map: GraphPersonMapSearchMap;
  onClear: () => void;
  onSelect: (characterId: string) => void;
};

type MapSearchPick = Pick<GraphPersonMapSearchSource, "map" | "onSelect"> & {
  event: Event;
  picked: RefObject<Nullable<string>>;
  returnFocus: RefObject<Nullable<HTMLElement>>;
};

export function GraphPersonMapSearchDialog({
  copy = "mapSearch",
  map,
  onOpenChange,
  onSelect,
  open,
  returnFocus,
}: Pick<GraphPersonMapSearchSource, "map" | "onSelect"> & {
  copy?: GraphMapSearchCopy;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocus: RefObject<Nullable<HTMLElement>>;
}) {
  const t = useTranslations("relationships.workspace");
  const picked = useRef<Nullable<string>>(null);

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className={MAP_SEARCH.dialog}
        onCloseAutoFocus={(event) => {
          if (settlePick({ event, map, onSelect, picked, returnFocus })) return;
          event.preventDefault();
          returnFocus.current?.focus();
        }}
        onOpenAutoFocus={() => undefined}
        showCloseButton={false}
      >
        <DialogHeader className={MAP_SEARCH.header}>
          <DialogTitle className="text-lg">{t(`${copy}.title`)}</DialogTitle>
          <DialogDescription>{t(`${copy}.description`)}</DialogDescription>
        </DialogHeader>
        <GraphPersonMapSearchPanel
          copy={copy}
          label={t(`${copy}.label`)}
          map={map}
          onPick={(characterId) => {
            picked.current = characterId;
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function GraphPersonMapSearchPopover({
  compact = false,
  copy = "mapSearch",
  map,
  onClear,
  onSelect,
}: GraphPersonMapSearchSource & { compact?: boolean; copy?: GraphMapSearchCopy }) {
  const t = useTranslations("relationships.workspace");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picked = useRef<Nullable<string>>(null);
  const descriptionId = useId();
  const selected =
    map.selectedId === null ? null : (map.characters.get(map.selectedId)?.node ?? null);
  const field = MAP_SEARCH.field[compact ? "block" : "inline"];
  const clear =
    selected === null ? null : (
      <MapSearchClear
        copy={copy}
        onClear={() => {
          trigger.current?.focus({ preventScroll: true });
          onClear();
        }}
      />
    );

  if (compact) {
    return (
      <>
        <div className={field}>
          <MapSearchTrigger
            aria-haspopup="dialog"
            copy={copy}
            onClick={() => setOpen(true)}
            ref={trigger}
            selected={selected}
          />
          {clear}
        </div>
        <GraphPersonMapSearchDialog
          copy={copy}
          map={map}
          onOpenChange={setOpen}
          onSelect={onSelect}
          open={open}
          returnFocus={trigger}
        />
      </>
    );
  }

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <div className={field}>
        <PopoverTrigger asChild>
          <MapSearchTrigger copy={copy} ref={trigger} selected={selected} />
        </PopoverTrigger>
        {clear}
      </div>
      <PopoverContent
        align="start"
        aria-label={t(`${copy}.title`)}
        className={MAP_SEARCH.popover}
        collisionPadding={MAP_SEARCH.collisionPadding}
        onCloseAutoFocus={(event) => {
          settlePick({ event, map, onSelect, picked, returnFocus: trigger });
        }}
      >
        <PopoverHeader aria-hidden className={MAP_SEARCH.header}>
          <PopoverTitle className="text-base">{t(`${copy}.title`)}</PopoverTitle>
          <PopoverDescription id={descriptionId}>{t(`${copy}.description`)}</PopoverDescription>
        </PopoverHeader>
        <GraphPersonMapSearchPanel
          copy={copy}
          describedBy={descriptionId}
          label={t(`${copy}.title`)}
          map={map}
          onPick={(characterId) => {
            picked.current = characterId;
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function MapSearchClear({ copy, onClear }: { copy: GraphMapSearchCopy; onClear: () => void }) {
  const t = useTranslations("relationships.workspace");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={t(`${copy}.clear`)}
          className={MAP_SEARCH.clear}
          onClick={onClear}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <UiIcon name="x" size={16} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t(`${copy}.clearHint`)}</TooltipContent>
    </Tooltip>
  );
}

function MapSearchTrigger({
  copy,
  selected,
  ...props
}: ComponentProps<typeof Button> & {
  copy: GraphMapSearchCopy;
  selected: Nullable<CharacterGraphNodeView>;
}) {
  const t = useTranslations("relationships.workspace");

  return (
    <Button
      {...props}
      aria-label={
        selected === null ? undefined : t(`${copy}.selectedTrigger`, { name: selected.displayName })
      }
      className={cn(MAP_SEARCH.trigger, selected !== null && MAP_SEARCH.triggerWithClear)}
      type="button"
      variant="outline"
    >
      {selected === null ? (
        <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <GraphToolbarPickIcon icon={Search} tone="neutral" />
          <span className="truncate">{t(`${copy}.trigger`)}</span>
        </span>
      ) : (
        <GraphToolbarPickedValue
          caption={t(`${copy}.selectedCaption`)}
          icon={LocateFixed}
          name={selected.displayName}
          nameSlot={
            <TruncatedText
              className="max-w-full text-sm leading-5 text-foreground"
              text={selected.displayName}
            />
          }
          tone="neutral"
        />
      )}
      <ChevronDown aria-hidden className="text-muted-foreground" />
    </Button>
  );
}

function settlePick({ event, map, onSelect, picked, returnFocus }: MapSearchPick): boolean {
  const characterId = picked.current;
  picked.current = null;
  if (characterId === null || !map.characters.has(characterId)) return false;
  event.preventDefault();
  returnFocus.current?.focus();
  onSelect(characterId);
  return true;
}
