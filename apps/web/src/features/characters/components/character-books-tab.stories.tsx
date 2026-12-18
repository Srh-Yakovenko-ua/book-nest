import type { BookCharacterView } from "@app/shared";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ComponentProps } from "react";

import { useRef } from "react";
import { fn } from "storybook/test";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";

import {
  makeBookCharacterView,
  makeCharacterAppearanceBook,
  makeCharacterBookExploreSummary,
} from "../model/characters.fixtures";
import { useCharacterHubNavigation } from "../model/use-character-hub-navigation";
import { CharacterBooksTab } from "./character-books-tab";

const STORY = {
  characterId: "0f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
  characterName: "Ґеральт",
  counts: { belowSearch: 14, withSearch: 15 },
  idTails: {
    appearance: "-0000-4000-9000-000000000000",
    book: "-0000-4000-8000-000000000000",
  },
  impressions: [
    { bookIndex: 1, text: "Тут він уперше здається живою людиною, а не легендою з корчми." },
    { bookIndex: 8, text: "Сподобався." },
  ],
  refetchExploreSummary: fn<CharacterExploreSummaryQuery["refetch"]>(),
  titles: [
    "Останнє бажання",
    "Меч призначення",
    "Кров ельфів",
    "Час презирства",
    "Хрещення вогнем",
    "Вежа ластівки",
    "Володарка озера",
    "Сезон гроз",
    "Хроніки Вишгорода: вартова північної брами, що пам’ятає кожну зиму, кожну облогу й кожне ім’я",
    "Відьмацькі шляхи",
    "Пісні Лютика, зібрані та прокоментовані за рукописами з бібліотеки Оксенфуртської академії",
    "Зимові вогні Каер Морхена",
    "Темерійські легенди. Книга перша: про лицарів, які так і не повернулися з-за Понтару",
    "Ніч довгих іклів",
    "Небо над Цінтрою",
  ],
  viewports: {
    desktop1366: {
      name: "Desktop 1366",
      styles: { height: "768px", width: "1366px" },
      type: "desktop",
    },
    phone390: {
      name: "Phone 390",
      styles: { height: "844px", width: "390px" },
      type: "mobile",
    },
  },
} as const;

type BooksTabStoryArgs = Pick<ComponentProps<typeof CharacterBooksTab>, "appearances" | "layout">;

function appearanceOf(title: string, index: number): BookCharacterView {
  const bookId = uuidOf(index, STORY.idTails.book);
  return makeBookCharacterView({
    book: makeCharacterAppearanceBook({ id: bookId, title }),
    bookId,
    characterId: STORY.characterId,
    id: uuidOf(index, STORY.idTails.appearance),
    personalImpression:
      STORY.impressions.find((impression) => impression.bookIndex === index)?.text ?? null,
  });
}

function appearancesOf(count: number): BookCharacterView[] {
  return STORY.titles.slice(0, count).map((title, index) => appearanceOf(title, index));
}

function CharacterBooksTabStory({ appearances, layout }: BooksTabStoryArgs) {
  const panelRef = useRef<HTMLDivElement>(null);
  const navigation = useCharacterHubNavigation(appearances);

  return (
    <div ref={panelRef} tabIndex={-1}>
      <CharacterBooksTab
        appearances={appearances}
        characterId={STORY.characterId}
        characterName={STORY.characterName}
        exploreSummary={exploreSummaryOf(appearances)}
        fallbackFocusRef={panelRef}
        layout={layout}
        list={navigation.booksList}
        onOpenBookContent={() => undefined}
        onReturnToList={navigation.returnToBooksList}
        onSelectBook={navigation.openBook}
      />
    </div>
  );
}

function exploreSummaryOf(appearances: readonly BookCharacterView[]): CharacterExploreSummaryQuery {
  return {
    data: {
      books: appearances.map(({ bookId }) => makeCharacterBookExploreSummary({ bookId })),
      characterId: STORY.characterId,
    },
    isError: false,
    isFetching: false,
    refetch: STORY.refetchExploreSummary,
  };
}

function uuidOf(index: number, tail: string): string {
  return `${String(index + 1).padStart(8, "0")}${tail}`;
}

const meta = {
  args: {
    appearances: appearancesOf(STORY.counts.withSearch),
    layout: "wide",
  },
  component: CharacterBooksTabStory,
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    viewport: { options: STORY.viewports },
  },
  tags: ["ai-generated"],
  title: "Characters/CharacterBooksTab",
} satisfies Meta<typeof CharacterBooksTabStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const FifteenBooks: Story = {};

export const FourteenBooks: Story = {
  args: { appearances: appearancesOf(STORY.counts.belowSearch) },
};

export const FifteenBooksNarrow: Story = {
  args: { layout: "narrow" },
};
