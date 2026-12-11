import { NOTE_CHARACTER_CHIPS } from "../model/note-characters";

export type NoteCardLayout = keyof typeof NOTE_CARD_LAYOUT;

type NoteCardLayoutSpec = {
  characterLimit: number;
  gate: string;
  preview: string;
  shell: string;
  title: string;
};

const NOTE_CARD_SHELL =
  "flex w-full min-w-0 flex-col gap-2.5 rounded-xl border border-border bg-card p-4 shadow-card transition-[box-shadow,border-color] duration-200 ease-out focus-within:border-accent-border focus-within:shadow-hover hover:border-accent-border hover:shadow-hover motion-reduce:transition-none";

export const NOTE_CARD_LAYOUT = {
  compact: {
    characterLimit: NOTE_CHARACTER_CHIPS.narrowLimit,
    gate: "gap-1 px-3 py-4 md:h-auto",
    preview: "line-clamp-3",
    shell: "flex w-full min-w-0 flex-col gap-2 rounded-lg border border-border bg-background p-3",
    title: "text-sm",
  },
  embedded: {
    characterLimit: NOTE_CHARACTER_CHIPS.wideLimit,
    gate: "md:h-auto",
    preview: "line-clamp-5",
    shell: NOTE_CARD_SHELL,
    title: "text-base",
  },
  grid: {
    characterLimit: NOTE_CHARACTER_CHIPS.narrowLimit,
    gate: "md:h-auto",
    preview: "line-clamp-5",
    shell: `${NOTE_CARD_SHELL} flex-1`,
    title: "text-base",
  },
  list: {
    characterLimit: NOTE_CHARACTER_CHIPS.wideLimit,
    gate: "md:h-auto",
    preview: "line-clamp-3",
    shell: NOTE_CARD_SHELL,
    title: "text-base",
  },
} as const satisfies Record<string, NoteCardLayoutSpec>;
