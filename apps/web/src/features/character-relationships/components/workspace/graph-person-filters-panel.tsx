"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";

import {
  type RelationshipCategory,
  RelationshipCategorySchema,
  type RelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";
import { RotateCcw, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import {
  countGraphWorkspaceFilters,
  toAllowedGraphWorkspaceTypes,
} from "../../model/workspace/graph-workspace-params";

type GraphPersonFilters = {
  categories: RelationshipCategory[];
  types: RelationshipType[];
};

type GraphPersonFiltersBodyProps = GraphPersonFilters & {
  onChange: (filters: GraphPersonFilters) => void;
};

type GraphPersonFiltersPanelProps = GraphPersonFiltersBodyProps & {
  onReset: () => void;
  triggerId: string;
};

const EMPTY_FILTERS: GraphPersonFilters = { categories: [], types: [] };

export function GraphPersonFiltersPanel({
  categories,
  onChange,
  onReset,
  triggerId,
  types,
}: GraphPersonFiltersPanelProps) {
  const t = useTranslations("relationships.workspace");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<GraphPersonFilters>(EMPTY_FILTERS);
  const filterCount = countGraphWorkspaceFilters({ categories, types });
  const hasNoFilters = filterCount === 0 && countGraphWorkspaceFilters(draft) === 0;

  return (
    <Sheet
      onOpenChange={(next) => {
        if (next) setDraft({ categories, types });
        setOpen(next);
      }}
      open={open}
    >
      <SheetTrigger asChild>
        <Button id={triggerId} type="button" variant="outline">
          <UiIcon name="filter" size={16} />
          {filterCount === 0
            ? t("filters.trigger")
            : t("filters.triggerCount", { count: filterCount })}
        </Button>
      </SheetTrigger>
      <SheetContent
        className="gap-0 data-[side=right]:w-full sm:max-w-md"
        onEscapeKeyDown={keepOpenWhileClearingSearch}
        showCloseButton={false}
        side="right"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 py-3 pr-2">
          <div className="flex min-w-0 flex-col gap-1 pt-1">
            <SheetTitle>{t("filters.panel.title")}</SheetTitle>
            <SheetDescription>{t("help.filters")}</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              aria-label={t("filters.panel.close")}
              className="size-11 shrink-0 text-muted-foreground"
              size="icon"
              type="button"
              variant="ghost"
            >
              <UiIcon name="x" size={18} />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <GraphPersonFiltersBody
            categories={draft.categories}
            onChange={setDraft}
            types={draft.types}
          />
        </div>
        <SheetFooter>
          <Button
            aria-disabled={hasNoFilters}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onClick={() => {
              if (hasNoFilters) return;
              onReset();
              setDraft(EMPTY_FILTERS);
            }}
            type="button"
            variant="ghost"
          >
            <RotateCcw aria-hidden className="size-4" />
            {t("filters.reset")}
          </Button>
          <Button
            onClick={() => {
              onChange(draft);
              setOpen(false);
            }}
            type="button"
          >
            {t("filters.panel.apply")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function GraphPersonFiltersBody({ categories, onChange, types }: GraphPersonFiltersBodyProps) {
  const t = useTranslations("relationships.workspace.filters.panel");
  const tControls = useTranslations("relationships.graph.controls");
  const labels = useRelationshipLabels();
  const ids = { categories: useId(), explanation: useId(), types: useId() };
  const [query, setQuery] = useState("");
  const allowedTypes = toAllowedGraphWorkspaceTypes(categories);
  const needle = query.trim().toLocaleLowerCase();
  const typeOptions = RelationshipTypeSchema.options.flatMap((type) => {
    if (allowedTypes !== null && !allowedTypes.has(type)) return [];
    const label = labels.type(type);
    return needle === "" || label.toLocaleLowerCase().includes(needle) ? [{ label, type }] : [];
  });
  const hasNoTypeMatches = typeOptions.length === 0;

  function clearQueryOnEscape(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape" || query === "") return;
    event.preventDefault();
    setQuery("");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium" id={ids.categories}>
          {t("categories")}
        </h3>
        <div
          aria-labelledby={ids.categories}
          className="grid grid-cols-2 gap-x-4 gap-y-3"
          role="group"
        >
          {RelationshipCategorySchema.options.map((category) => {
            const checkboxId = `${ids.categories}-${category}`;
            return (
              <div className="flex min-w-0 items-center gap-2" key={category}>
                <Checkbox
                  checked={categories.includes(category)}
                  className="cursor-pointer"
                  id={checkboxId}
                  onCheckedChange={(checked) =>
                    onChange({
                      categories: RelationshipCategorySchema.options.filter((option) =>
                        option === category ? checked === true : categories.includes(option),
                      ),
                      types,
                    })
                  }
                />
                <Label className="min-w-0 cursor-pointer font-normal" htmlFor={checkboxId}>
                  {labels.category(category)}
                </Label>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium" id={ids.types}>
            {t("types")}
          </h3>
          <p className="text-xs text-muted-foreground" id={ids.explanation}>
            {t("explanation")}
          </p>
        </div>
        <InputGroup className="h-9 rounded-full">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("searchLabel")}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={clearQueryOnEscape}
            placeholder={t("search")}
            type="search"
            value={query}
          />
        </InputGroup>
        <div>
          <p
            className={cn("text-sm text-muted-foreground", hasNoTypeMatches && "py-2")}
            role="status"
          >
            {hasNoTypeMatches ? tControls("types.empty") : null}
          </p>
          {hasNoTypeMatches ? null : (
            <div
              aria-describedby={ids.explanation}
              aria-labelledby={ids.types}
              className="flex flex-col gap-3"
              role="group"
            >
              {typeOptions.map(({ label, type }) => {
                const checkboxId = `${ids.types}-${type}`;
                return (
                  <div className="flex min-w-0 items-start gap-2" key={type}>
                    <Checkbox
                      checked={types.includes(type)}
                      className="mt-px cursor-pointer"
                      id={checkboxId}
                      onCheckedChange={(checked) =>
                        onChange({
                          categories,
                          types: RelationshipTypeSchema.options.filter((option) =>
                            option === type ? checked === true : types.includes(option),
                          ),
                        })
                      }
                    />
                    <Label
                      className="min-w-0 cursor-pointer leading-snug font-normal"
                      htmlFor={checkboxId}
                    >
                      {label}
                    </Label>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function keepOpenWhileClearingSearch(event: KeyboardEvent): void {
  const { target } = event;
  if (target instanceof HTMLInputElement && target.value !== "") event.preventDefault();
}
