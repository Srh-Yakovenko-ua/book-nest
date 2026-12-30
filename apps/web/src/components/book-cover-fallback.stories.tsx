import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect } from "storybook/test";

import { cn } from "@/lib/utils";

import { BookCoverFallback } from "./book-cover-fallback";

const SEEDS_BY_COVER = [
  "00000000-0000-4000-8000-000000000005",
  "00000000-0000-4000-8000-000000000006",
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
  "00000000-0000-4000-8000-000000000004",
] as const;

const LONG_WORD_TITLES = [
  "Гаррі Поттер і смертельні реліквії",
  "Найвідповідальніший",
  "Нескінченноперехоплюваний",
  "Науково-фантастичний збірник",
  "Псевдо-нескінченноперехоплюваний",
  "The Spider-Man",
  "Counterrevolutionaries",
  "The Unputdownable Counterrevolutionaries",
] as const;

const TITLES = {
  long: "Сто років самотності та ще одна дуже довга назва для перевірки переносу",
  short: "Дюна",
} as const;

const WORD_PART = /[^\s-]+-?/gu;

const COVER_WIDTHS = ["w-56", "w-28", "w-14"] as const;

const meta = {
  args: {
    seed: SEEDS_BY_COVER[0],
    sizes: "14rem",
    title: TITLES.short,
  },
  component: BookCoverFallback,
  decorators: [
    (Story) => (
      <div className="w-56">
        <Story />
      </div>
    ),
  ],
  tags: ["ai-generated"],
  title: "Components/BookCoverFallback",
} satisfies Meta<typeof BookCoverFallback>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Titled: Story = {
  args: { className: "aspect-3/4 w-full rounded-lg" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(TITLES.short)).toBeInTheDocument();
  },
};

export const AllTones: Story = {
  decorators: [
    (Story) => (
      <div className="w-full max-w-5xl">
        <Story />
      </div>
    ),
  ],
  render: () => (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
      {SEEDS_BY_COVER.flatMap((seed) => [
        <BookCoverFallback
          className="aspect-3/4 w-full rounded-lg"
          key={`${seed}-short`}
          seed={seed}
          sizes="(min-width: 1024px) 10rem, 45vw"
          title={TITLES.short}
        />,
        <BookCoverFallback
          className="aspect-3/4 w-full rounded-lg"
          key={`${seed}-long`}
          seed={seed}
          sizes="(min-width: 1024px) 10rem, 45vw"
          title={TITLES.long}
        />,
      ])}
    </div>
  ),
};

export const LongWords: Story = {
  decorators: [
    (Story) => (
      <div className="w-5xl">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const titles = canvasElement.querySelectorAll<HTMLElement>(
      "[data-slot=book-cover-fallback-title]",
    );
    await expect(titles).toHaveLength(LONG_WORD_TITLES.length * COVER_WIDTHS.length);
    for (const title of titles) {
      await expect(brokenWords(title)).toEqual([]);
    }
  },
  render: () => (
    <div className="flex flex-col gap-4">
      {COVER_WIDTHS.map((width) => (
        <div className="flex flex-wrap gap-4" key={width}>
          {LONG_WORD_TITLES.map((title, index) => (
            <BookCoverFallback
              className={cn("aspect-3/4 rounded-lg", width)}
              key={title}
              seed={SEEDS_BY_COVER[index % SEEDS_BY_COVER.length] ?? SEEDS_BY_COVER[0]}
              sizes="14rem"
              title={title}
            />
          ))}
        </div>
      ))}
    </div>
  ),
};

export const Thumbnails: Story = {
  render: () => (
    <div className="flex gap-2">
      {SEEDS_BY_COVER.map((seed) => (
        <BookCoverFallback className="h-12 w-9 rounded-sm" key={seed} seed={seed} sizes="2.25rem" />
      ))}
    </div>
  ),
};

function brokenWords(title: HTMLElement): string[] {
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const broken: string[] = [];
  const box = title.getBoundingClientRect();

  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (const match of (node.textContent ?? "").matchAll(WORD_PART)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const word = range.getBoundingClientRect();
      const isWhole = range.getClientRects().length === 1;
      const fits = word.left >= box.left - 1 && word.right <= box.right + 1;
      if (!isWhole || !fits) broken.push(match[0]);
    }
  }

  return broken;
}
