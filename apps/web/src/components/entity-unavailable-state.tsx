"use client";

import type { Nullable } from "@app/shared";

import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Illustration } from "@/components/illustration";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isNothingFocused } from "@/lib/focus-on-mount";

type EntityUnavailableStateProps = {
  description?: string;
  headingLevel: 1 | 2;
  recoveryHref: string;
  recoveryLabel: string;
  title: string;
};

export function EntityUnavailableState({
  description,
  headingLevel,
  recoveryHref,
  recoveryLabel,
  title,
}: EntityUnavailableStateProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const descriptionId = useId();
  const [headingTookFocus, setHeadingTookFocus] = useState(false);
  const [attachHeading] = useState(() => (heading: Nullable<HTMLHeadingElement>) => {
    if (heading === null || !isNothingFocused()) return;
    heading.focus();
    setHeadingTookFocus(true);
  });

  return (
    <div
      className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      role={headingTookFocus ? undefined : "alert"}
    >
      <Illustration name="error-not-found" size="sm" />
      <div className="flex flex-col gap-2">
        <Heading
          aria-describedby={description === undefined ? undefined : descriptionId}
          className="rounded-md font-heading text-xl font-medium text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          ref={attachHeading}
          tabIndex={-1}
        >
          {title}
        </Heading>
        {description === undefined ? null : (
          <p className="text-sm leading-relaxed text-muted-foreground" id={descriptionId}>
            {description}
          </p>
        )}
      </div>
      <Button asChild variant="secondary">
        <Link href={recoveryHref}>
          <UiIcon name="arrow-left" size={16} />
          {recoveryLabel}
        </Link>
      </Button>
    </div>
  );
}
