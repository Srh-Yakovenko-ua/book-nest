import type { ReactNode } from "react";

import { useId } from "react";

import { cn } from "@/lib/utils";

type FilterSectionProps = {
  children: ReactNode;
  className?: string;
  description?: string;
  descriptionId?: string;
  title: string;
  titleId?: string;
};

export function FilterSection({
  children,
  className,
  description,
  descriptionId: descriptionIdOverride,
  title,
  titleId: titleIdOverride,
}: FilterSectionProps) {
  const generatedTitleId = useId();
  const generatedDescriptionId = useId();
  const titleId = titleIdOverride ?? generatedTitleId;
  const descriptionId = descriptionIdOverride ?? generatedDescriptionId;
  const hasDescription = description !== undefined;

  return (
    <div
      aria-describedby={hasDescription ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={cn("flex min-w-0 flex-col gap-2", className)}
      data-slot="filter-section"
      role="group"
    >
      <div className="flex flex-col gap-0.5">
        <span className="text-[0.8125rem] font-semibold text-ink" id={titleId}>
          {title}
        </span>
        {hasDescription ? (
          <p className="text-xs text-muted-foreground" id={descriptionId}>
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
