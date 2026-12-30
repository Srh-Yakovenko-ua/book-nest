"use client";

import * as React from "react";

import { UiIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

type TagInputProps = Omit<
  React.ComponentProps<"input">,
  "defaultValue" | "onChange" | "readOnly" | "value"
> & {
  atMax?: boolean;
  chipStyle?: (tag: string) => React.CSSProperties;
  draft: string;
  hasActiveOption?: () => boolean;
  inputClassName?: string;
  onCommitDraft: () => void;
  onDraftChange: (draft: string) => void;
  onValueChange: (value: string[]) => void;
  removeLabel: (tag: string) => string;
  value: string[];
};

function TagInput({
  "aria-invalid": ariaInvalid,
  atMax,
  chipStyle,
  className,
  disabled,
  draft,
  id,
  inputClassName,
  hasActiveOption,
  onCommitDraft,
  onDraftChange,
  onValueChange,
  ref,
  removeLabel,
  value,
  ...props
}: TagInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const isInvalid = ariaInvalid === true || ariaInvalid === "true";

  React.useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(
    ref,
    () => inputRef.current,
  );

  const removeTag = (target: string) => {
    onValueChange(value.filter((tag) => tag !== target));
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && hasActiveOption?.() === true) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      onCommitDraft();
      return;
    }
    if (event.key === "Backspace" && draft === "" && !event.repeat) {
      const last = value.at(-1);
      if (last !== undefined) removeTag(last);
    }
  };

  return (
    <div
      className={cn(
        "flex min-h-12 cursor-text flex-wrap items-center gap-2 rounded-lg border border-input bg-field px-2.5 py-2 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-disabled:cursor-not-allowed has-disabled:bg-secondary has-disabled:opacity-60 md:min-h-10 md:py-1.25",
        isInvalid &&
          "border-destructive focus-within:border-destructive focus-within:ring-destructive/20",
        className,
      )}
      data-slot="tag-input"
    >
      {value.map((tag) => (
        <span
          className="inline-flex min-h-7 max-w-full items-center gap-1 rounded-full bg-accent py-0 pr-1.5 pl-2.5 text-sm font-semibold text-accent-foreground"
          data-slot="tag-input-chip"
          key={tag}
          style={chipStyle?.(tag)}
        >
          <UiIcon aria-hidden className="shrink-0 opacity-70" name="hash" size={12} />
          <span className="min-w-0 wrap-anywhere">{tag}</span>
          {disabled ? null : (
            <button
              aria-label={removeLabel(tag)}
              className="relative grid size-[18px] shrink-0 cursor-pointer place-items-center rounded-full text-current opacity-65 transition-[opacity,background-color] after:absolute after:-inset-[3px] hover:bg-current/15 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none max-md:size-11"
              data-slot="tag-input-remove"
              onClick={() => removeTag(tag)}
              type="button"
            >
              <UiIcon className="size-3" name="x" size={12} />
            </button>
          )}
        </span>
      ))}
      <input
        aria-invalid={isInvalid}
        autoComplete="off"
        className={cn(
          "h-7 min-w-[90px] flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-muted-foreground read-only:cursor-not-allowed disabled:cursor-not-allowed max-md:h-11 max-md:text-base",
          inputClassName,
        )}
        disabled={disabled}
        id={id}
        onChange={(event) => onDraftChange(event.target.value)}
        onKeyDown={handleKeyDown}
        readOnly={atMax}
        ref={inputRef}
        value={draft}
        {...props}
      />
    </div>
  );
}

export { TagInput };
