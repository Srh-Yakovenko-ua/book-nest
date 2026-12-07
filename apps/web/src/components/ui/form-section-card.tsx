import type { ReactNode } from "react";

import { useId } from "react";

import type { UiIconName } from "@/components/icons";

import { UiIcon } from "@/components/icons";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

type FormSectionCardCollapse = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  summary?: string;
};

type FormSectionCardHeadingLevel = keyof typeof FORM_SECTION_CARD_HEADING.tags;

type FormSectionCardProps = {
  children: ReactNode;
  collapse?: FormSectionCardCollapse;
  headingLevel: FormSectionCardHeadingLevel;
  icon: UiIconName;
  subtitle?: string;
  title: string;
  variant?: FormSectionCardVariant;
};

type FormSectionCardVariant = keyof typeof FORM_SECTION_CARD_APPEARANCE;

const FORM_SECTION_CARD_HEADING = {
  column: "flex min-w-0 flex-1 flex-col gap-0.5",
  subtitle: "text-xs wrap-break-word text-muted-foreground",
  tags: { 3: "h3", 4: "h4" },
  title:
    "font-heading text-sm leading-tight font-semibold tracking-normal wrap-break-word text-ink",
  triggerHeading: "font-sans tracking-normal text-inherit",
} as const;

const FORM_SECTION_CARD_APPEARANCE = {
  card: {
    chevron: "mt-1 shrink-0 text-muted-foreground",
    content: "flex flex-col gap-4",
    header: "flex items-start gap-3",
    iconSize: 18,
    iconTile: "grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground",
    openSection: "gap-4",
    section:
      "flex flex-col rounded-xl border border-border bg-card p-4 text-card-foreground shadow-detail-block",
    summary: "truncate text-xs text-foreground",
    trigger:
      "flex w-full cursor-pointer items-start gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  },
  row: {
    chevron:
      "shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground motion-reduce:transition-none",
    content: "flex flex-col gap-4 px-3 pt-1 pb-4 sm:px-4",
    header: "flex items-center gap-3 px-3 py-2.5 sm:px-4",
    iconSize: 16,
    iconTile: "grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground",
    openSection: "",
    section: "flex min-w-0 flex-col text-card-foreground",
    summary: "truncate text-xs text-muted-foreground",
    trigger:
      "group flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset max-sm:min-h-11 sm:px-4",
  },
} as const;

export function FormSectionCard({
  children,
  collapse,
  headingLevel,
  icon,
  subtitle,
  title,
  variant = "card",
}: FormSectionCardProps) {
  const appearance = FORM_SECTION_CARD_APPEARANCE[variant];
  const Heading = FORM_SECTION_CARD_HEADING.tags[headingLevel];
  const headingId = useId();
  const ids = {
    subtitle: `${headingId}-subtitle`,
    summary: `${headingId}-summary`,
    title: `${headingId}-title`,
  };
  const collapsedSummary = collapse === undefined || collapse.open ? undefined : collapse.summary;
  const descriptionIds = [
    subtitle === undefined ? null : ids.subtitle,
    collapsedSummary === undefined ? null : ids.summary,
  ].filter((id) => id !== null);

  const iconTile = (
    <span aria-hidden className={appearance.iconTile}>
      <UiIcon name={icon} size={appearance.iconSize} />
    </span>
  );
  const subtitleText =
    subtitle === undefined ? null : (
      <span className={FORM_SECTION_CARD_HEADING.subtitle} id={ids.subtitle}>
        {subtitle}
      </span>
    );

  if (collapse === undefined) {
    return (
      <section className={cn(appearance.section, appearance.openSection)}>
        <div className={appearance.header}>
          {iconTile}
          <div className={FORM_SECTION_CARD_HEADING.column}>
            <Heading className={FORM_SECTION_CARD_HEADING.title} id={ids.title}>
              {title}
            </Heading>
            {subtitleText}
          </div>
        </div>
        <div className={appearance.content}>{children}</div>
      </section>
    );
  }

  return (
    <Collapsible asChild onOpenChange={collapse.onOpenChange} open={collapse.open}>
      <section className={cn(appearance.section, collapse.open && appearance.openSection)}>
        <Heading className={FORM_SECTION_CARD_HEADING.triggerHeading}>
          <CollapsibleTrigger asChild>
            <button
              aria-describedby={descriptionIds.length === 0 ? undefined : descriptionIds.join(" ")}
              aria-labelledby={ids.title}
              className={appearance.trigger}
              type="button"
            >
              {iconTile}
              <span className={FORM_SECTION_CARD_HEADING.column}>
                <span className={FORM_SECTION_CARD_HEADING.title} id={ids.title}>
                  {title}
                </span>
                {subtitleText}
                {collapsedSummary === undefined ? null : (
                  <span className={appearance.summary} id={ids.summary}>
                    {collapsedSummary}
                  </span>
                )}
              </span>
              <UiIcon
                aria-hidden
                className={appearance.chevron}
                name={collapse.open ? "chevron-up" : "chevron-down"}
                size={16}
              />
            </button>
          </CollapsibleTrigger>
        </Heading>
        <CollapsibleContent className={appearance.content}>{children}</CollapsibleContent>
      </section>
    </Collapsible>
  );
}
