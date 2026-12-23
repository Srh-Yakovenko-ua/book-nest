"use client";

import type { ReactNode } from "react";

import { useId, useState } from "react";

import { UiIcon, type UiIconName } from "@/components/icons";
import { cn } from "@/lib/utils";

import { SectionCompleteBadge } from "./section-complete-badge";

type FormSectionProps = {
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  complete?: boolean;
  completeLabel?: string;
  description?: ReactNode;
  hasError?: boolean;
  icon: UiIconName;
  isCollapsible?: boolean;
  summary?: ReactNode;
  title: ReactNode;
};

export function FormSection({
  action,
  children,
  className,
  complete = false,
  completeLabel,
  description,
  hasError = false,
  icon,
  isCollapsible = false,
  summary,
  title,
}: FormSectionProps) {
  const contentId = useId();
  const attention = hasError ? "error" : complete ? "populated" : "none";
  const [seenAttention, setSeenAttention] = useState(attention);
  const [isOpen, setIsOpen] = useState(attention !== "none");
  const isRevealed = !isCollapsible || isOpen;
  const caption = isRevealed ? description : (summary ?? description);

  if (seenAttention !== attention) {
    setSeenAttention(attention);
    if (attention !== "none") setIsOpen(true);
  }

  return (
    <section
      className={cn(
        "flex flex-col gap-5 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-detail-block md:p-6",
        className,
      )}
    >
      <header className="relative flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 grow basis-64 items-center gap-3">
          <span className="relative grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
            <UiIcon name={icon} size={18} />
            {complete ? <SectionCompleteBadge /> : null}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="font-heading text-base leading-tight font-semibold text-ink">
              {isCollapsible ? (
                <button
                  aria-controls={contentId}
                  aria-expanded={isOpen}
                  className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                  onClick={() => setIsOpen(hasError || !isOpen)}
                  type="button"
                >
                  {title}
                </button>
              ) : (
                title
              )}
              {complete && completeLabel ? (
                <span className="sr-only"> — {completeLabel}</span>
              ) : null}
            </h2>
            {caption === undefined ? null : (
              <p className="text-sm text-muted-foreground">{caption}</p>
            )}
          </div>
          {isCollapsible ? (
            <UiIcon
              aria-hidden
              className={cn(
                "shrink-0 text-muted-foreground transition-transform duration-200",
                isOpen && "rotate-180",
              )}
              name="chevron-down"
              size={18}
            />
          ) : null}
        </div>
        {action === undefined ? null : <div className="ml-auto shrink-0">{action}</div>}
      </header>
      {isCollapsible ? (
        <div className="flex flex-col gap-5" hidden={!isOpen} id={contentId}>
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}
