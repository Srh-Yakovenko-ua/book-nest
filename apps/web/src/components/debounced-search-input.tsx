"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { COLLECTION_CONTROL_SIZE } from "@/components/catalog/collection-control-size";
import { UiIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

const SEARCH_COMMIT = {
  debounceMs: 300,
  minLength: 2,
} as const;

const SEARCH_INPUT_CLASS = {
  clear:
    "absolute right-2 grid size-6 cursor-pointer place-items-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
  input:
    "w-full rounded-md border border-input bg-field pr-10 pl-10 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground hover:border-accent-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
  size: {
    collection: {
      clear: "after:absolute max-sm:right-2.5 max-sm:after:-inset-2.5",
      input: cn(COLLECTION_CONTROL_SIZE.height, "max-sm:pr-12"),
    },
    default: {
      clear: "",
      input: "h-10",
    },
  },
} as const;

type DebouncedSearchInputProps = {
  clearLabel?: string;
  inputRef?: RefObject<Nullable<HTMLInputElement>>;
  isCommittable?: (value: string) => boolean;
  label: string;
  maxLength?: number;
  onClear: () => void;
  onSearch: (value: string) => void;
  placeholder: string;
  resetKey?: number | string;
  size?: DebouncedSearchInputSize;
  value: string;
};

type DebouncedSearchInputSize = keyof typeof SEARCH_INPUT_CLASS.size;

export function DebouncedSearchInput({
  clearLabel,
  inputRef,
  isCommittable = defaultIsCommittable,
  label,
  maxLength,
  onClear,
  onSearch,
  placeholder,
  resetKey,
  size = "default",
  value,
}: DebouncedSearchInputProps) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState({ resetKey, value });
  const [lastSent, setLastSent] = useState(value);
  const [unacknowledged, setUnacknowledged] = useState<readonly string[]>([]);
  const [externalSyncCount, setExternalSyncCount] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onSearchRef = useRef(onSearch);
  const isCommittableRef = useRef(isCommittable);
  const ownInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = inputRef ?? ownInputRef;
  const sizeClass = SEARCH_INPUT_CLASS.size[size];

  if (value !== synced.value || resetKey !== synced.resetKey) {
    const acknowledgedAt = resetKey === synced.resetKey ? unacknowledged.indexOf(value) : -1;
    setSynced({ resetKey, value });
    if (acknowledgedAt === -1) {
      setDraft(value);
      setLastSent(value);
      setUnacknowledged([]);
      setExternalSyncCount(externalSyncCount + 1);
    } else {
      setUnacknowledged(unacknowledged.slice(acknowledgedAt + 1));
    }
  }

  useEffect(() => {
    onSearchRef.current = onSearch;
    isCommittableRef.current = isCommittable;
  });

  useEffect(() => () => clearTimeout(timerRef.current), [externalSyncCount]);

  function rememberSent(query: string) {
    setLastSent(query);
    setUnacknowledged((previous) => [...previous, query]);
  }

  function commit(next: string) {
    const normalized = normalizeSearchQuery(next);
    const query = isCommittableRef.current(normalized) ? normalized : "";
    if (query === lastSent) return;
    rememberSent(query);
    onSearchRef.current(query);
  }

  function handleChange(next: string) {
    setDraft(next);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => commit(next), SEARCH_COMMIT.debounceMs);
  }

  function handleClear() {
    clearTimeout(timerRef.current);
    if (lastSent !== "") rememberSent("");
    setDraft("");
    searchInputRef.current?.focus();
    onClear();
  }

  return (
    <div className="relative flex items-center">
      <UiIcon
        aria-hidden
        className="pointer-events-none absolute left-3 text-muted-foreground"
        name="search"
        size={18}
      />
      <input
        aria-label={label}
        autoComplete="off"
        className={cn(SEARCH_INPUT_CLASS.input, sizeClass.input)}
        enterKeyHint="search"
        maxLength={maxLength}
        onChange={(event) => handleChange(event.target.value)}
        placeholder={placeholder}
        ref={searchInputRef}
        type="text"
        value={draft}
      />
      {draft.length > 0 ? (
        <button
          aria-label={clearLabel}
          className={cn(SEARCH_INPUT_CLASS.clear, sizeClass.clear)}
          onClick={handleClear}
          type="button"
        >
          <UiIcon name="x" size={16} />
          {clearLabel === undefined ? <DefaultClearSearchLabel /> : null}
        </button>
      ) : null}
    </div>
  );
}

export function normalizeSearchQuery(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function DefaultClearSearchLabel() {
  const t = useTranslations("common.collection.search");
  return <span className="sr-only">{t("clear")}</span>;
}

function defaultIsCommittable(value: string): boolean {
  return value.length === 0 || value.length >= SEARCH_COMMIT.minLength;
}
