import type { SpoilerGateVariant } from "@/components/spoiler-gate";

export type NoteCardLayout = keyof typeof NOTE_CARD_LAYOUT;

type NoteCardLayoutSpec = {
  avatarLimit: number;
  gate: SpoilerGateVariant;
  preview: string;
  shell: string;
  title: string;
  triggerRadius: NoteCardTriggerRadius;
};

type NoteCardTriggerRadius = {
  overlay: string;
  stretched: string;
};

export const NOTE_CARD_HINT_LAYER = "pointer-events-none relative z-10";

export const NOTE_CARD_FOCUS_TARGET = "a[href]:not([tabindex='-1']), button:not([tabindex='-1'])";

const NOTE_CARD_SHELL =
  "relative isolate flex w-full min-w-0 flex-col gap-2.5 rounded-xl border border-border bg-card p-4 shadow-card transition-[box-shadow,border-color] duration-200 ease-out focus-within:border-accent-border focus-within:shadow-hover hover:border-accent-border hover:shadow-hover motion-reduce:transition-none";

const NOTE_CARD_TRIGGER_RADIUS = {
  lg: { overlay: "rounded-lg", stretched: "after:rounded-lg" },
  xl: { overlay: "rounded-xl", stretched: "after:rounded-xl" },
} as const satisfies Record<string, NoteCardTriggerRadius>;

export const NOTE_CARD_LAYOUT = {
  compact: {
    avatarLimit: 3,
    gate: "compact",
    preview: "line-clamp-3",
    shell:
      "relative isolate flex w-full min-w-0 flex-col gap-2 rounded-lg border border-border bg-background p-3",
    title: "text-sm",
    triggerRadius: NOTE_CARD_TRIGGER_RADIUS.lg,
  },
  embedded: {
    avatarLimit: 6,
    gate: "whole",
    preview: "line-clamp-5",
    shell: NOTE_CARD_SHELL,
    title: "text-base",
    triggerRadius: NOTE_CARD_TRIGGER_RADIUS.xl,
  },
  grid: {
    avatarLimit: 4,
    gate: "whole",
    preview: "line-clamp-3",
    shell: NOTE_CARD_SHELL,
    title: "text-base",
    triggerRadius: NOTE_CARD_TRIGGER_RADIUS.xl,
  },
  list: {
    avatarLimit: 6,
    gate: "whole",
    preview: "line-clamp-5",
    shell: NOTE_CARD_SHELL,
    title: "text-base",
    triggerRadius: NOTE_CARD_TRIGGER_RADIUS.xl,
  },
} as const satisfies Record<string, NoteCardLayoutSpec>;
