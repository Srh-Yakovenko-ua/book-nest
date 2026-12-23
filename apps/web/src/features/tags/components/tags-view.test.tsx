import "@testing-library/jest-dom/vitest";

import type {
  PaginatedTagCatalog,
  TagCatalogListItem,
  TagDeletionPreviewView,
  TagsCatalogFacetsView,
  TagsSummaryView,
} from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";

import { QueryClient } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { tagsKeys } from "../api/tags-keys";
import { TagsView } from "./tags-view";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/tags",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

type RecordedRequest = {
  body: unknown;
  method: string;
  path: string;
  searchParams: URLSearchParams;
};

type Reply = (request: RecordedRequest) => Promise<Response>;

const SLOW_BURN: TagCatalogListItem = {
  booksCount: 3,
  charactersCount: 2,
  color: "rose",
  description: "Повільний розвиток почуттів",
  id: "tag-slow-burn",
  name: "slow burn",
  type: "trope",
  usageCount: 5,
};

const COZY: TagCatalogListItem = {
  booksCount: 0,
  charactersCount: 0,
  color: "parchment",
  description: null,
  id: "tag-cozy",
  name: "cozy",
  type: "atmosphere",
  usageCount: 0,
};

const FACETS: TagsCatalogFacetsView = {
  quickCounts: { all: 2, books: 1, characters: 1, unused: 1, used: 1 },
};

const SUMMARY: TagsSummaryView = {
  colorCounts: {
    forest: 0,
    honey: 0,
    lavender: 0,
    parchment: 1,
    rose: 1,
    sage: 0,
    sky: 0,
    terracotta: 0,
  },
  mostUsed: null,
  taggedBooksCount: 3,
  taggedCharactersCount: 2,
  totalBooksCount: 10,
  totalCharactersCount: 4,
  totalTagsCount: 2,
  typeCounts: { atmosphere: 1, character: 0, custom: 0, format: 0, theme: 0, trope: 1 },
  usageDistribution: { booksOnly: 0, both: 1, charactersOnly: 0, unused: 1 },
};

const PREVIEW: TagDeletionPreviewView = {
  bookLinksCount: 3,
  characterLinksCount: 0,
  expectedImpact: "tag-impact-1",
};

const translateResults = createTranslator({ locale: "uk", messages, namespace: "tags.results" });

const RESULTS_COPY = messages.common.collection.results;

const VIEW_COPY = messages.common.collection.view;

const requests: RecordedRequest[] = [];

const viewport = mockIntersectionObserver();

beforeEach(() => {
  signInAs("reader-a");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.warning).mockClear();
  requests.length = 0;
});

describe("TagsView", () => {
  it("renders the header, the catalog and the counter", async () => {
    mockTagsApi();

    renderTags();

    expect(screen.getByRole("heading", { level: 1, name: "Теги" })).toBeInTheDocument();
    expect(
      screen.getByText("Створюйте та впорядковуйте власну систему тегів для книг і персонажів"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Додати тег" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByText("Повільний розвиток почуттів")).toBeInTheDocument();
    expect(screen.getByText(translateResults("total", { count: 2 }))).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Жанри" })).not.toBeInTheDocument();
    expect(loadMoreRegion()).toBeUndefined();
  });

  it("shows quick-filter counts from facets and keeps the chips usable when facets fail", async () => {
    mockTagsApi();
    const { unmount } = renderTags();

    expect(await quickFilter("Невикористані")).toHaveTextContent("Невикористані1");
    unmount();

    mockTagsApi({ "GET /api/tags/catalog/facets": failure(500) });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("", (event) => urlUpdates.push(event));

    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    const unused = await quickFilter("Невикористані");
    expect(unused).toHaveTextContent(/^Невикористані$/);

    await userEvent.click(unused);

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?filter=unused"));
  });

  it("appends the next page when the catalog end scrolls into view and stops on the last page", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        json(
          request.searchParams.get("pageNumber") === "2"
            ? page([COZY], { page: 2, pagesCount: 2, totalCount: 2 })
            : page([SLOW_BURN], { pagesCount: 2, totalCount: 2 }),
        ),
    });

    renderTags();

    expect(
      await screen.findByText(translateResults("partial", { loaded: 1, total: 2 })),
    ).toBeInTheDocument();
    viewport.enterViewport();

    expect(await screen.findByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByText(translateResults("total", { count: 2 }))).toBeInTheDocument();
    expect(loadMoreRegion()).toBeUndefined();

    viewport.enterViewport();

    expect(requestsTo("GET /api/tags/catalog").map((r) => r.searchParams.get("pageSize"))).toEqual([
      "20",
      "20",
    ]);
  });

  it("keeps loaded rows and offers a retry when the next page fails", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        request.searchParams.get("pageNumber") === "2"
          ? failure(500)()
          : json(page([SLOW_BURN], { pagesCount: 2, totalCount: 2 })),
    });

    renderTags();

    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    viewport.enterViewport();

    expect(await screen.findByText("Не вдалося завантажити ще теги.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Спробувати знову" })).toBeInTheDocument();
  });

  it("shows the first-use state when no tags exist", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": () => json(page([])),
      "GET /api/tags/summary": () =>
        json({
          ...SUMMARY,
          totalTagsCount: 0,
          usageDistribution: { booksOnly: 0, both: 0, charactersOnly: 0, unused: 0 },
        }),
    });

    renderTags();

    expect(await screen.findByText(messages.tags.states.firstUse.title)).toBeInTheDocument();
    expect(screen.queryByLabelText("Пошук тегу")).not.toBeInTheDocument();
  });

  it("shows the positive all-used state only for filter=unused without q/type/color", async () => {
    const summary = {
      ...SUMMARY,
      usageDistribution: { booksOnly: 0, both: 2, charactersOnly: 0, unused: 0 },
    };
    mockTagsApi({
      "GET /api/tags/catalog": () => json(page([])),
      "GET /api/tags/summary": () => json(summary),
    });
    const { unmount } = renderTags("?filter=unused");

    expect(
      await screen.findByRole("heading", { name: "Усі теги використовуються" }),
    ).toBeInTheDocument();
    unmount();

    renderTags("?filter=unused&type=trope");

    expect(await screen.findByText("Тегів за цими умовами не знайдено")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Усі теги використовуються" }),
    ).not.toBeInTheDocument();
  });

  it("renders chips for type/color only and clears them with q while keeping sort", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?q=cozy&type=trope&color=rose&filter=unused&sort=name_asc", (event) =>
      urlUpdates.push(event),
    );

    const chips = await screen.findByRole("group", { name: "Активні фільтри" });
    expect(screen.getByLabelText("Пошук тегу")).toHaveValue("cozy");
    expect(within(chips).getAllByRole("button")).toHaveLength(3);
    expect(within(chips).getByText("Тропи")).toBeInTheDocument();
    expect(within(chips).getByText("Пудрова троянда")).toBeInTheDocument();
    expect(within(chips).queryByText("Невикористані")).not.toBeInTheDocument();

    await userEvent.click(
      within(chips).getByRole("button", { name: messages.common.filters.clearAll }),
    );

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?sort=name_asc"));
  });

  describe("Summary and sidebar", () => {
    it("renders four summary cards with a non-clickable tie indicator", async () => {
      mockTagsApi({
        "GET /api/tags/summary": () =>
          json({
            ...SUMMARY,
            mostUsed: {
              leaders: [
                { booksCount: 3, charactersCount: 2, id: SLOW_BURN.id, name: "slow burn" },
                { booksCount: 5, charactersCount: 0, id: "tag-other", name: "found family" },
              ],
              leadersCount: 3,
              usageCount: 5,
            },
          }),
      });

      renderTags();

      for (const label of [
        "Усього тегів",
        "Книг із тегами",
        "Персонажів із тегами",
        "Найуживаніший тег",
      ]) {
        expect(await screen.findByText(label)).toBeInTheDocument();
      }
      expect(screen.getByText("Книги: 3 · Персонажі: 2")).toBeInTheDocument();
      expect(screen.getByText("ще 2 теги")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /ще 2 теги/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /ще 2 теги/ })).not.toBeInTheDocument();
      expect(screen.getByText("1 невикористаний")).toBeInTheDocument();
    });

    it("never renders NaN or Infinity for an empty library and character population", async () => {
      mockTagsApi({
        "GET /api/tags/summary": () =>
          json({
            ...SUMMARY,
            taggedBooksCount: 0,
            taggedCharactersCount: 0,
            totalBooksCount: 0,
            totalCharactersCount: 0,
          }),
      });

      renderTags();

      expect(await screen.findByText(messages.tags.summary.facts.noBooks)).toBeInTheDocument();
      expect(screen.getByText(messages.tags.summary.facts.noCharacters)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/NaN|Infinity|∞/);
    });

    it("keeps the catalog usable and offers a local retry when the summary fails", async () => {
      mockTagsApi({ "GET /api/tags/summary": failure(500) });

      renderTags();

      expect(
        await screen.findByRole("heading", { level: 3, name: "slow burn" }),
      ).toBeInTheDocument();
      expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
      expect(screen.queryByRole("complementary", { name: "Огляд тегів" })).not.toBeInTheDocument();

      await userEvent.click(
        screen.getByRole("button", { name: messages.common.summaryError.retry }),
      );

      await waitFor(() => expect(requestsTo("GET /api/tags/summary")).toHaveLength(2));
    });

    it("keeps the cards and the sidebar with one notice when a background summary refetch fails", async () => {
      let summaryAttempts = 0;
      mockTagsApi({
        "GET /api/tags/summary": () => {
          summaryAttempts += 1;
          return summaryAttempts === 1 ? json(SUMMARY) : failure(500)();
        },
      });
      const { queryClient } = renderTags();
      expect(await screen.findByText("Усього тегів")).toBeInTheDocument();

      await act(() => queryClient.refetchQueries({ queryKey: tagsKeys.summary }));

      expect(requestsTo("GET /api/tags/summary")).toHaveLength(2);
      expect(queryClient.getQueryState(tagsKeys.summary)?.status).toBe("error");
      expect(screen.getByText("Усього тегів")).toBeInTheDocument();
      expect(screen.getByRole("complementary", { name: "Огляд тегів" })).toBeInTheDocument();
      expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
      expect(await screen.findAllByText(messages.common.refetchError)).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    });

    it("sets filter=unused from the attention block while keeping q, type, color and sort", async () => {
      mockTagsApi();
      const urlUpdates: UrlUpdateEvent[] = [];
      renderTags("?q=cozy&type=trope&color=rose&sort=name_asc", (event) => urlUpdates.push(event));

      const sidebar = await screen.findByRole("complementary", { name: "Огляд тегів" });
      await userEvent.click(within(sidebar).getByRole("button", { name: /ще не використов/ }));

      await waitFor(() => {
        const params = new URLSearchParams(urlUpdates.at(-1)?.queryString);
        expect(params.get("filter")).toBe("unused");
        expect(params.get("q")).toBe("cozy");
        expect(params.getAll("type")).toEqual(["trope"]);
        expect(params.getAll("color")).toEqual(["rose"]);
        expect(params.get("sort")).toBe("name_asc");
      });
    });

    it("lists all six types, toggles type[] and color[], and keeps usage informational", async () => {
      mockTagsApi();
      const urlUpdates: UrlUpdateEvent[] = [];
      renderTags("?type=trope", (event) => urlUpdates.push(event));

      const sidebar = await screen.findByRole("complementary", { name: "Огляд тегів" });
      const structure = within(sidebar).getByRole("region", { name: "Структура тегів" });
      expect(within(structure).getAllByRole("button")).toHaveLength(6);
      expect(within(structure).getByRole("button", { name: /^Тропи: 1 тег/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(within(structure).getByRole("button", { name: /^Теми: 0 тегів/ })).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      await userEvent.click(within(structure).getByRole("button", { name: /^Атмосфера/ }));
      await waitFor(() =>
        expect(new URLSearchParams(urlUpdates.at(-1)?.queryString).get("type")).toBe(
          "trope,atmosphere",
        ),
      );

      const palette = within(sidebar).getByRole("region", { name: "Палітра тегів" });
      expect(within(palette).getAllByRole("button")).toHaveLength(8);
      await userEvent.click(
        within(palette).getByRole("button", { name: "Пудрова троянда: 1 тег" }),
      );
      await waitFor(() =>
        expect(new URLSearchParams(urlUpdates.at(-1)?.queryString).get("color")).toBe("rose"),
      );

      const usage = within(sidebar).getByRole("region", { name: "Де використовуються" });
      expect(within(usage).getByText("Лише в книгах")).toBeInTheDocument();
      expect(within(usage).queryAllByRole("button")).toHaveLength(0);
      expect(screen.getByRole("button", { name: "Огляд тегів" })).toBeInTheDocument();
    });
  });

  describe("Add dialog", () => {
    it("opens with custom type and parchment color, maps a duplicate name to the field", async () => {
      mockTagsApi({ "POST /api/tags": failure(409) });
      renderTags();

      await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
      const dialog = await screen.findByRole("dialog");

      expect(within(dialog).getByRole("combobox", { name: "Тип тегу" })).toHaveTextContent(
        "Власний тег",
      );
      expect(within(dialog).getByRole("radio", { name: "Пергамент" })).toBeChecked();

      await userEvent.type(within(dialog).getByLabelText("Назва тегу"), "slow burn");
      await userEvent.click(within(dialog).getByRole("button", { name: "Додати тег" }));

      expect(await within(dialog).findByText("Такий тег уже існує")).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Назва тегу")).toHaveValue("slow burn");
      expect(within(dialog).getByLabelText("Назва тегу")).toHaveAttribute("aria-invalid", "true");
    });

    it("moves the color selection with the arrow keys through a single tab stop", async () => {
      mockTagsApi();
      renderTags();

      await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
      const dialog = await screen.findByRole("dialog");
      const colors = within(dialog).getByRole("radiogroup", { name: "Колір тегу" });
      const tabbable = () =>
        within(colors)
          .getAllByRole("radio")
          .filter((radio) => radio.tabIndex === 0);

      expect(tabbable()).toEqual([within(colors).getByRole("radio", { name: "Пергамент" })]);

      within(colors).getByRole("radio", { name: "Пергамент" }).focus();
      await userEvent.keyboard("{ArrowRight}");

      const terracotta = within(colors).getByRole("radio", { name: "Теракота" });
      expect(terracotta).toBeChecked();
      expect(terracotta).toHaveFocus();
      expect(tabbable()).toEqual([terracotta]);

      await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(within(colors).getByRole("radio", { name: "Пудрова троянда" })).toHaveFocus();
    });

    it("names the chosen color and previews the tag capsule as it is typed", async () => {
      mockTagsApi();
      renderTags();

      await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
      const dialog = await screen.findByRole("dialog");
      const preview = within(dialog).getByRole("group", { name: "Попередній вигляд" });

      expect(within(dialog).getByText("Обрано: Пергамент")).toBeInTheDocument();
      expect(preview).toHaveTextContent("Назва тегу");
      expect(preview.style.backgroundColor).toBe("var(--tag-parchment)");

      await userEvent.type(within(dialog).getByLabelText("Назва тегу"), "slow burn");
      await userEvent.click(within(dialog).getByRole("radio", { name: "Небесний" }));

      expect(within(dialog).getByText("Обрано: Небесний")).toBeInTheDocument();
      expect(preview).toHaveTextContent("slow burn");
      expect(preview.style.backgroundColor).toBe("var(--tag-sky)");
      expect(preview.style.color).toBe("var(--tag-sky-foreground)");
    });

    it("keeps the dialog open and blocks a repeat when the result is unknown", async () => {
      mockTagsApi({ "POST /api/tags": failure(500) });
      renderTags();

      await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
      const dialog = await screen.findByRole("dialog");
      await userEvent.type(within(dialog).getByLabelText("Назва тегу"), "new tag");
      await userEvent.click(within(dialog).getByRole("button", { name: "Додати тег" }));

      expect(
        await within(dialog).findByText(messages.common.outcome.unresolved),
      ).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Додати тег" })).toBeDisabled();
      expect(requestsTo("POST /api/tags")).toHaveLength(1);
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("creates the tag, closes and announces Тег додано", async () => {
      mockTagsApi({ "POST /api/tags": () => json(createdTag(), 201) });
      renderTags();

      await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
      const dialog = await screen.findByRole("dialog");
      await userEvent.type(within(dialog).getByLabelText("Назва тегу"), "  found   family ");
      await userEvent.click(within(dialog).getByRole("button", { name: "Додати тег" }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Тег додано"));
      expect(requestsTo("POST /api/tags")[0]?.body).toEqual({
        color: "parchment",
        name: "found family",
        type: "custom",
      });
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });
  });

  describe("Edit dialog", () => {
    it("keeps save disabled while pristine and sends only the changed fields", async () => {
      mockTagsApi({ "PATCH /api/tags/tag-slow-burn": () => json(createdTag()) });
      renderTags();

      await openTagAction("slow burn", "Редагувати");
      const dialog = await screen.findByRole("dialog");
      const save = within(dialog).getByRole("button", { name: "Зберегти зміни" });
      expect(save).toBeDisabled();

      await userEvent.clear(within(dialog).getByLabelText(/Опис/));
      await userEvent.type(within(dialog).getByLabelText(/Опис/), "Новий опис");
      expect(save).toBeEnabled();
      await userEvent.click(save);

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Зміни збережено"));
      expect(requestsTo("PATCH /api/tags/tag-slow-burn")[0]?.body).toEqual({
        description: "Новий опис",
      });
    });

    it("maps a duplicate name to the name field and asks before discarding it", async () => {
      mockTagsApi({ "PATCH /api/tags/tag-slow-burn": failure(409) });
      renderTags();

      await openTagAction("slow burn", "Редагувати");
      const dialog = await screen.findByRole("dialog");
      const name = within(dialog).getByLabelText("Назва тегу");
      await userEvent.clear(name);
      await userEvent.type(name, "cozy");
      await userEvent.click(within(dialog).getByRole("button", { name: "Зберегти зміни" }));

      expect(await within(dialog).findByText("Такий тег уже існує")).toBeInTheDocument();

      await userEvent.click(within(dialog).getByRole("button", { name: "Скасувати" }));

      const discard = await screen.findByRole("alertdialog", { name: "Відхилити зміни?" });
      await userEvent.click(within(discard).getByRole("button", { name: "Відхилити зміни" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("sends no second save while the result of the edit is unknown", async () => {
      mockTagsApi({ "PATCH /api/tags/tag-slow-burn": failure(500) });
      renderTags();

      await openTagAction("slow burn", "Редагувати");
      const dialog = await screen.findByRole("dialog");
      const name = within(dialog).getByLabelText("Назва тегу");
      await userEvent.clear(name);
      await userEvent.type(name, "slow fire");
      const save = within(dialog).getByRole("button", { name: messages.common.form.save });
      await userEvent.click(save);
      const check = await within(dialog).findByRole("button", {
        name: messages.common.outcome.check,
      });

      expect(save).toBeDisabled();
      await userEvent.type(name, "{Enter}");
      const readsBefore = requestsTo("GET /api/tags/catalog").length;
      await userEvent.click(check);

      await waitFor(() =>
        expect(requestsTo("GET /api/tags/catalog").length).toBeGreaterThan(readsBefore),
      );
      expect(
        await within(dialog).findByText(messages.common.outcome.unresolved),
      ).toBeInTheDocument();
      expect(name).toHaveValue("slow fire");
      expect(save).toBeDisabled();
      expect(requestsTo("PATCH /api/tags/tag-slow-burn")).toHaveLength(1);
    });

    it("stays open on Escape while the edit is saving and closes once it is saved", async () => {
      const saving = deferred<Response>();
      mockTagsApi({ "PATCH /api/tags/tag-slow-burn": () => saving.promise });
      renderTags();

      await openTagAction("slow burn", "Редагувати");
      const dialog = await screen.findByRole("dialog", { name: "Редагувати тег" });
      const save = within(dialog).getByRole("button", { name: "Зберегти зміни" });
      await userEvent.clear(within(dialog).getByLabelText(/Опис/));
      await userEvent.type(within(dialog).getByLabelText(/Опис/), "Новий опис");
      await userEvent.click(save);
      await waitFor(() => expect(save).toBeDisabled());

      await userEvent.keyboard("{Escape}");

      expect(screen.getByRole("dialog", { name: "Редагувати тег" })).toBeInTheDocument();

      saving.resolve(await json(createdTag()));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Зміни збережено"));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });
  });

  describe("Delete dialog", () => {
    it("keeps confirm disabled until the preview succeeds and never falls back to row counts", async () => {
      let previewAttempts = 0;
      mockTagsApi({
        "GET /api/tags/tag-slow-burn/deletion-preview": () => {
          previewAttempts += 1;
          return previewAttempts === 1 ? failure(500)() : json(PREVIEW);
        },
      });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      expect(confirm).toBeDisabled();

      expect(
        await within(dialog).findByText(messages.common.confirmation.previewError),
      ).toBeInTheDocument();
      expect(confirm).toBeDisabled();
      expect(within(dialog).queryByText(/Буде прибрано/)).not.toBeInTheDocument();

      await userEvent.click(
        within(dialog).getByRole("button", { name: messages.common.confirmation.retryPreview }),
      );

      expect(
        await within(dialog).findByText("Буде прибрано звʼязки з 3 книгами"),
      ).toBeInTheDocument();
      expect(within(dialog).queryByText(/персонаж(ем|ами|а)$/)).not.toBeInTheDocument();
      expect(within(dialog).getByText("Книги залишаться у вашій бібліотеці.")).toBeInTheDocument();
      expect(within(dialog).getByText("Персонажі залишаться без змін.")).toBeInTheDocument();
      expect(within(dialog).getByText("Цю дію неможливо скасувати.")).toBeInTheDocument();
      await waitFor(() => expect(confirm).toBeEnabled());
    });

    it("keeps confirm disabled on a quick reopen until the fresh preview resolves", async () => {
      const freshPreview = deferred<Response>();
      mockTagsApi({
        "GET /api/tags/tag-slow-burn/deletion-preview": () =>
          requestsTo("GET /api/tags/tag-slow-burn/deletion-preview").length === 1
            ? json(PREVIEW)
            : freshPreview.promise,
      });
      renderTags("", undefined, productionLikeClient());
      const openDialog = async () => {
        await openTagAction("slow burn", "Видалити тег");
        return screen.findByRole("alertdialog");
      };

      const firstDialog = await openDialog();
      await waitFor(() =>
        expect(within(firstDialog).getByRole("button", { name: "Видалити тег" })).toBeEnabled(),
      );
      await userEvent.click(within(firstDialog).getByRole("button", { name: "Скасувати" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

      const reopened = await openDialog();
      const confirm = within(reopened).getByRole("button", { name: "Видалити тег" });
      await waitFor(() =>
        expect(requestsTo("GET /api/tags/tag-slow-burn/deletion-preview")).toHaveLength(2),
      );
      expect(confirm).toBeDisabled();

      freshPreview.resolve(
        new Response(
          JSON.stringify({
            bookLinksCount: 1,
            characterLinksCount: 0,
            expectedImpact: "tag-impact-2",
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
      );

      expect(
        await within(reopened).findByText("Буде прибрано звʼязок із 1 книгою"),
      ).toBeInTheDocument();
      await waitFor(() => expect(confirm).toBeEnabled());
    });

    it("deletes once, closes and announces success", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () =>
          Promise.resolve(new Response(null, { status: 204 })),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      await waitFor(() => expect(confirm).toBeEnabled());

      await userEvent.dblClick(confirm);

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Тег видалено"));
      expect(requestsTo("DELETE /api/tags/tag-slow-burn")).toHaveLength(1);
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    });

    it("deletes with the impact the reader consented to", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () =>
          Promise.resolve(new Response(null, { status: 204 })),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();
      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      await waitFor(() => expect(confirm).toBeEnabled());

      await userEvent.click(confirm);

      await waitFor(() => expect(requestsTo("DELETE /api/tags/tag-slow-burn")).toHaveLength(1));
      expect(
        requestsTo("DELETE /api/tags/tag-slow-burn")[0]?.searchParams.get("expectedImpact"),
      ).toBe("tag-impact-1");
    });

    it("keeps the dialog open with an inline error when the server rejects the delete", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () =>
          json({ code: "tag_not_found", message: "gone" }, 404),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      await waitFor(() => expect(confirm).toBeEnabled());
      await userEvent.click(confirm);

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Не вдалося видалити тег. Спробуйте ще раз.",
      );
      expect(toast.success).not.toHaveBeenCalled();
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });

    it("closes and admits an unknown outcome when the server fails", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": failure(500),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      await waitFor(() => expect(confirm).toBeEnabled());
      await userEvent.click(confirm);

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(toast.warning).toHaveBeenCalledWith(
        messages.common.outcome.unknownTitle,
        expect.anything(),
      );
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("replaces the counts with the changed impact and warns inline without retrying", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () =>
          json(
            {
              code: "tag_impact_changed",
              details: {
                preview: {
                  bookLinksCount: 2,
                  characterLinksCount: 1,
                  expectedImpact: "tag-impact-2",
                },
              },
              message: "changed",
            },
            409,
          ),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();
      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      await within(dialog).findByText("Буде прибрано звʼязки з 3 книгами");

      await userEvent.click(within(dialog).getByRole("button", { name: "Видалити тег" }));

      expect(
        await within(dialog).findByText("Буде прибрано звʼязки з 2 книгами"),
      ).toBeInTheDocument();
      expect(within(dialog).getByText("Буде прибрано звʼязок із 1 персонажем")).toBeInTheDocument();
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        messages.tags.deleteDialog.impactChanged,
      );
      expect(requestsTo("DELETE /api/tags/tag-slow-burn")).toHaveLength(1);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("consents to the changed impact on the next confirmation", async () => {
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () =>
          requestsTo("DELETE /api/tags/tag-slow-burn").length === 1
            ? json(
                {
                  code: "tag_impact_changed",
                  details: {
                    preview: {
                      bookLinksCount: 2,
                      characterLinksCount: 1,
                      expectedImpact: "tag-impact-2",
                    },
                  },
                  message: "changed",
                },
                409,
              )
            : Promise.resolve(new Response(null, { status: 204 })),
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();
      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      await within(dialog).findByText("Буде прибрано звʼязки з 3 книгами");
      await userEvent.click(within(dialog).getByRole("button", { name: "Видалити тег" }));
      await within(dialog).findByText("Буде прибрано звʼязки з 2 книгами");

      await userEvent.click(within(dialog).getByRole("button", { name: "Видалити тег" }));

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Тег видалено"));
      expect(
        requestsTo("DELETE /api/tags/tag-slow-burn")[1]?.searchParams.get("expectedImpact"),
      ).toBe("tag-impact-2");
    });

    it("warns that uncounted links to trashed books and archived characters go too", async () => {
      mockTagsApi({ "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW) });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      await within(dialog).findByText("Буде прибрано звʼязки з 3 книгами");

      expect(within(dialog).getByText(messages.tags.deleteDialog.hiddenScope)).toBeInTheDocument();
    });

    it("says no book or character has the tag and still warns about uncounted links", async () => {
      mockTagsApi({
        "GET /api/tags/tag-slow-burn/deletion-preview": () =>
          json({ ...PREVIEW, bookLinksCount: 0, characterLinksCount: 0 }),
      });
      renderTags();

      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");

      expect(
        await within(dialog).findByText(messages.tags.deleteDialog.noLinks),
      ).toBeInTheDocument();
      expect(within(dialog).getByText(messages.tags.deleteDialog.hiddenScope)).toBeInTheDocument();
    });

    it("only closes and keeps focus on the tag when the delete ends after sign-out", async () => {
      const pendingDelete = deferred<Response>();
      mockTagsApi({
        "DELETE /api/tags/tag-slow-burn": () => pendingDelete.promise,
        "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
      });
      renderTags();
      await openTagAction("slow burn", "Видалити тег");
      const dialog = await screen.findByRole("alertdialog");
      const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
      await waitFor(() => expect(confirm).toBeEnabled());
      await userEvent.click(confirm);
      await within(dialog).findByRole("button", { name: messages.common.pending.deleting });

      clearRecoveryFeedback();
      pendingDelete.resolve(new Response(null, { status: 204 }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Дії з тегом «slow burn»" })).toHaveFocus(),
      );
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([
      { endSession: clearRecoveryFeedback, way: "signed out" },
      { endSession: () => signInAs("reader-b"), way: "switched accounts" },
    ])(
      "only closes when the impact turns out to have changed after the user $way",
      async ({ endSession }) => {
        const pendingDelete = deferred<Response>();
        mockTagsApi({
          "DELETE /api/tags/tag-slow-burn": () => pendingDelete.promise,
          "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
        });
        renderTags();
        await openTagAction("slow burn", "Видалити тег");
        const dialog = await screen.findByRole("alertdialog");
        await within(dialog).findByText("Буде прибрано звʼязки з 3 книгами");
        await userEvent.click(within(dialog).getByRole("button", { name: "Видалити тег" }));
        await within(dialog).findByRole("button", { name: messages.common.pending.deleting });

        endSession();
        pendingDelete.resolve(
          await json(
            {
              code: "tag_impact_changed",
              details: {
                preview: {
                  bookLinksCount: 2,
                  characterLinksCount: 1,
                  expectedImpact: "tag-impact-2",
                },
              },
              message: "changed",
            },
            409,
          ),
        );

        await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
        expect(
          screen.queryByText(messages.tags.deleteDialog.impactChanged),
        ).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(requestsTo("DELETE /api/tags/tag-slow-burn")).toHaveLength(1);
        expect(toast.error).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
        expect(toast.warning).not.toHaveBeenCalled();
      },
    );
  });
});

describe("TagsView grid and list views", () => {
  it("renders cards in a grid by default without writing a view param", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("", (event) => urlUpdates.push(event));

    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    expect(screen.getByRole("radio", { name: "Сітка" })).toHaveAttribute("aria-checked", "true");
    expect(catalogList()).toHaveClass("grid", "sm:grid-cols-2");
    expect(urlUpdates).toHaveLength(0);
  });

  it("switches to the list and writes view=list while keeping the other params", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?filter=used&sort=name_asc", (event) => urlUpdates.push(event));
    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    await userEvent.click(screen.getByRole("radio", { name: "Список" }));

    await waitFor(() =>
      expect(urlUpdates.at(-1)?.queryString).toBe("?filter=used&sort=name_asc&view=list"),
    );
    expect(catalogList()).not.toHaveClass("grid");
    expect(within(tagItem("slow burn")).getByText("Повільний розвиток почуттів")).toHaveClass(
      "truncate",
    );
    expect(screen.getByText(translateResults("found", { count: 2 }))).toBeInTheDocument();
  });

  it("offers the grid and list views as one named radio group", async () => {
    mockTagsApi();
    renderTags("?view=list");

    const views = await screen.findByRole("radiogroup", { name: VIEW_COPY.label });
    expect(within(views).getByRole("radio", { name: VIEW_COPY.list })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(views).getByRole("radio", { name: VIEW_COPY.grid })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("shows a skeleton that matches the active view while the first page loads", async () => {
    mockTagsApi({ "GET /api/tags/catalog": () => new Promise<Response>(() => undefined) });
    const { unmount } = renderTags();

    expect(await within(catalogRegion()).findByRole("generic", { busy: true })).toHaveClass("grid");
    unmount();

    renderTags("?view=list");

    expect(await within(catalogRegion()).findByRole("generic", { busy: true })).toHaveClass(
      "flex-col",
    );
  });

  it.each(["", "?view=list"])(
    "shows only books and characters counts, never a total (%s)",
    async (searchParams) => {
      mockTagsApi();
      renderTags(searchParams);
      await screen.findByRole("heading", { level: 3, name: "slow burn" });

      const item = tagItem("slow burn");
      const [booksTerm, charactersTerm] = within(item).getAllByRole("term");
      const [booksValue, charactersValue] = within(item).getAllByRole("definition");
      expect(within(item).getAllByRole("term")).toHaveLength(2);
      expect(booksTerm).toHaveTextContent("Книги");
      expect(booksValue).toHaveTextContent("3");
      expect(charactersTerm).toHaveTextContent("Персонажі");
      expect(charactersValue).toHaveTextContent("2");
      expect(within(item).getByText("Троп")).toBeInTheDocument();
      expect(screen.queryByText("Усього")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Редагувати тег/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Видалити тег/ })).not.toBeInTheDocument();
    },
  );

  it.each(["", "?view=list"])(
    "shows a neutral note instead of counts for an unused tag (%s)",
    async (searchParams) => {
      mockTagsApi();
      renderTags(searchParams);
      await screen.findByRole("heading", { level: 3, name: "cozy" });

      const item = tagItem("cozy");
      expect(within(item).getByText("Ще не використовується")).toBeInTheDocument();
      expect(within(item).queryByText("Книги")).not.toBeInTheDocument();
      expect(within(item).queryByText("Персонажі")).not.toBeInTheDocument();
    },
  );

  it("clamps a long description to two lines and cuts a long name to one in the grid", async () => {
    const description = "Дуже довгий опис ".repeat(40).trim();
    const name = "дуже-довга-назва-тегу-без-пробілів-".repeat(6);
    mockTagsApi({
      "GET /api/tags/catalog": () => json(page([{ ...SLOW_BURN, description, name }])),
    });
    renderTags();

    await screen.findByRole("heading", { level: 3, name });
    expect(within(tagItem(name)).getByText(name)).toHaveClass("truncate");
    expect(within(tagItem(name)).getByText(description)).toHaveClass("line-clamp-2");
  });

  it("opens the Edit and Delete dialogs from the actions menu", async () => {
    mockTagsApi({ "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW) });
    renderTags();

    await userEvent.click(await screen.findByRole("button", { name: "Дії з тегом «slow burn»" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: "Видалити тег" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Редагувати" }));

    const editDialog = await screen.findByRole("dialog");
    expect(within(editDialog).getByLabelText("Назва тегу")).toHaveValue("slow burn");
    await userEvent.click(within(editDialog).getByRole("button", { name: "Скасувати" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await openTagAction("slow burn", "Видалити тег");

    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });

  it("opens the actions menu from the keyboard", async () => {
    mockTagsApi();
    renderTags("?view=list");
    const trigger = await screen.findByRole("button", { name: "Дії з тегом «cozy»" });

    trigger.focus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("menuitem", { name: "Редагувати" })).toBeInTheDocument();
  });
});

describe("TagsView URL state", () => {
  it("reconstructs search, quick filter, type, color and sort from a deep link", async () => {
    mockTagsApi();

    renderTags("?q=slow&filter=used&type=trope&color=rose&sort=name_asc");

    expect(await screen.findByLabelText("Пошук тегу")).toHaveValue("slow");
    expect(await quickFilter("Використовуються")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("combobox", { name: "Сортування" })).toHaveTextContent(
      "За назвою: А–Я",
    );
    const chips = screen.getByRole("group", { name: "Активні фільтри" });
    expect(within(chips).getByText("Тропи")).toBeInTheDocument();
    expect(within(chips).getByText("Пудрова троянда")).toBeInTheDocument();
    const [request] = requestsTo("GET /api/tags/catalog");
    expect(request?.searchParams.get("q")).toBe("slow");
    expect(request?.searchParams.get("filter")).toBe("used");
    expect(request?.searchParams.getAll("type")).toEqual(["trope"]);
    expect(request?.searchParams.getAll("color")).toEqual(["rose"]);
    expect(request?.searchParams.get("sort")).toBe("name_asc");
  });

  it("replaces the history entry on a quick filter and restores URL-owned state on back and forward", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    const { rerender } = renderTags("?q=cozy", (event) => urlUpdates.push(event));

    await userEvent.click(await quickFilter("Невикористані"));
    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?q=cozy&filter=unused"));
    expect(urlUpdates.at(-1)?.options.history).toBe("replace");

    rerender(
      <NuqsTestingAdapter hasMemory searchParams="?q=slow&filter=used">
        <TagsView />
      </NuqsTestingAdapter>,
    );
    await waitFor(() => expect(screen.getByLabelText("Пошук тегу")).toHaveValue("slow"));
    expect(await quickFilter("Використовуються")).toHaveAttribute("aria-checked", "true");

    rerender(
      <NuqsTestingAdapter hasMemory searchParams="?q=cozy">
        <TagsView />
      </NuqsTestingAdapter>,
    );
    await waitFor(() => expect(screen.getByLabelText("Пошук тегу")).toHaveValue("cozy"));
    expect(await quickFilter("Усі")).toHaveAttribute("aria-checked", "true");
    await waitFor(() => {
      const latest = requestsTo("GET /api/tags/catalog").at(-1);
      expect(latest?.searchParams.get("q")).toBe("cozy");
      expect(latest?.searchParams.get("filter")).toBe("all");
    });
  });

  it("replaces the history entry when the view changes", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("", (event) => urlUpdates.push(event));
    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    await userEvent.click(screen.getByRole("radio", { name: VIEW_COPY.list }));

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?view=list"));
    expect(urlUpdates.at(-1)?.options.history).toBe("replace");
  });

  it("replaces the history entry when the sort changes", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("", (event) => urlUpdates.push(event));
    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    await userEvent.click(
      screen.getByRole("combobox", { name: messages.common.collection.sort.label }),
    );
    await userEvent.click(await screen.findByRole("option", { name: messages.tags.sort.name_asc }));

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?sort=name_asc"));
    expect(urlUpdates.at(-1)?.options.history).toBe("replace");
  });
});

describe("TagsView search", () => {
  it("commits a normalized search only once 300 ms have passed", async () => {
    mockTagsApi();
    renderTags();
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const user = userEvent.setup({ delay: null });

    await settle(() => user.type(screen.getByLabelText("Пошук тегу"), "  slow   burn "));
    await act(() => vi.advanceTimersByTimeAsync(299));

    expect(catalogSearches()).toEqual([]);

    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(catalogSearches()).toEqual(["slow burn"]);
  });

  it("never sends a single-character search", async () => {
    mockTagsApi();
    renderTags();
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const user = userEvent.setup({ delay: null });

    await settle(() => user.type(screen.getByLabelText("Пошук тегу"), "s"));
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(catalogSearches()).toEqual([]);
    expect(screen.getByLabelText("Пошук тегу")).toHaveValue("s");
  });

  it("clears the committed search immediately without waiting for the debounce", async () => {
    mockTagsApi();
    renderTags("?q=slow&sort=name_asc");
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const user = userEvent.setup({ delay: null });

    await settle(() => user.click(screen.getByRole("button", { name: "Очистити пошук" })));
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(screen.getByLabelText("Пошук тегу")).toHaveValue("");
    const latest = requestsTo("GET /api/tags/catalog").at(-1);
    expect(latest?.searchParams.has("q")).toBe(false);
    expect(latest?.searchParams.get("sort")).toBe("name_asc");
  });

  it("keeps filters and sort and restarts paging from the first page when the search changes", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": (request) => {
        if (request.searchParams.get("q") === "cozy") return json(page([COZY]));
        return json(
          request.searchParams.get("pageNumber") === "2"
            ? page([COZY], { page: 2, pagesCount: 2, totalCount: 2 })
            : page([SLOW_BURN], { pagesCount: 2, totalCount: 2 }),
        );
      },
    });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?type=trope&sort=name_asc", (event) => urlUpdates.push(event));
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    viewport.enterViewport();
    expect(await screen.findByText(translateResults("found", { count: 2 }))).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Пошук тегу"), "cozy");

    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3, name: "slow burn" })).not.toBeInTheDocument();
    const searched = requestsTo("GET /api/tags/catalog").filter(
      (request) => request.searchParams.get("q") === "cozy",
    );
    expect(searched.map((request) => request.searchParams.get("pageNumber"))).toEqual(["1"]);
    expect(searched[0]?.searchParams.getAll("type")).toEqual(["trope"]);
    expect(searched[0]?.searchParams.get("sort")).toBe("name_asc");
    const params = new URLSearchParams(urlUpdates.at(-1)?.queryString);
    expect(params.get("q")).toBe("cozy");
    expect(params.get("type")).toBe("trope");
    expect(params.get("sort")).toBe("name_asc");
  });
});

describe("TagsView filters and sort", () => {
  it("keeps q, type, color and sort when the quick filter changes", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?q=cozy&type=trope&color=rose&sort=name_asc", (event) => urlUpdates.push(event));

    await userEvent.click(await quickFilter("Використовуються"));

    await waitFor(() =>
      expect(urlUpdates.at(-1)?.queryString).toBe(
        "?q=cozy&type=trope&color=rose&sort=name_asc&filter=used",
      ),
    );
  });

  it("applies the type and color selected in the filters sheet to the URL", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?filter=unused", (event) => urlUpdates.push(event));

    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.filters.trigger }),
    );
    const sheet = await screen.findByRole("dialog", { name: messages.common.filters.title });
    await userEvent.click(within(sheet).getByRole("button", { name: "Теми" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Тропи" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Шавлія" }));
    await userEvent.click(
      within(sheet).getByRole("button", { name: messages.common.filters.apply }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(urlUpdates.at(-1)?.queryString);
      expect(params.get("type")?.split(",").sort()).toEqual(["theme", "trope"]);
      expect(params.get("color")).toBe("sage");
      expect(params.get("filter")).toBe("unused");
    });
  });

  it("picks colors in the filters sheet as a swatch palette that applies only on submit", async () => {
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("", (event) => urlUpdates.push(event));

    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.filters.trigger }),
    );
    const sheet = await screen.findByRole("dialog", { name: messages.common.filters.title });
    const colorSection = within(sheet).getByRole("group", { name: "Колір тегу" });
    const palette = within(colorSection).getByRole("list");

    expect(within(palette).getAllByRole("button")).toHaveLength(8);
    expect(within(sheet).getByText("Колір не вибрано")).toBeInTheDocument();

    await userEvent.click(within(palette).getByRole("button", { name: "Небесний" }));
    await userEvent.click(within(palette).getByRole("button", { name: "Шавлія" }));

    expect(within(palette).getByRole("button", { name: "Небесний" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(sheet).getByText("Обрано: Шавлія, Небесний")).toBeInTheDocument();
    expect(urlUpdates).toEqual([]);

    await userEvent.click(within(palette).getByRole("button", { name: "Небесний" }));
    expect(within(sheet).getByText("Обрано: Шавлія")).toBeInTheDocument();

    await userEvent.click(
      within(sheet).getByRole("button", { name: messages.common.filters.reset }),
    );
    expect(within(sheet).getByText("Колір не вибрано")).toBeInTheDocument();
    expect(within(palette).getByRole("button", { name: "Шавлія" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps filters and restarts paging from the first page when the sort changes", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": (request) => {
        if (request.searchParams.get("sort") === "name_asc") return json(page([COZY, SLOW_BURN]));
        return json(
          request.searchParams.get("pageNumber") === "2"
            ? page([COZY], { page: 2, pagesCount: 2, totalCount: 2 })
            : page([SLOW_BURN], { pagesCount: 2, totalCount: 2 }),
        );
      },
    });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?type=trope&filter=used", (event) => urlUpdates.push(event));
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    viewport.enterViewport();
    await screen.findByText(translateResults("found", { count: 2 }));

    await userEvent.click(screen.getByRole("combobox", { name: "Сортування" }));
    await userEvent.click(await screen.findByRole("option", { name: "За назвою: А–Я" }));

    await waitFor(() =>
      expect(
        requestsTo("GET /api/tags/catalog")
          .filter((request) => request.searchParams.get("sort") === "name_asc")
          .map((request) => request.searchParams.get("pageNumber")),
      ).toEqual(["1"]),
    );
    const params = new URLSearchParams(urlUpdates.at(-1)?.queryString);
    expect(params.get("sort")).toBe("name_asc");
    expect(params.get("type")).toBe("trope");
    expect(params.get("filter")).toBe("used");
  });
});

describe("TagsView progressive paging", () => {
  it("keeps the loaded rows and announces loading while the next page is pending", async () => {
    const nextPage = deferred<Response>();
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        request.searchParams.get("pageNumber") === "2"
          ? nextPage.promise
          : json(page([SLOW_BURN], { pagesCount: 2, totalCount: 2 })),
    });
    renderTags();

    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    viewport.enterViewport();

    expect(await screen.findByText("Завантажуємо ще...")).toBeInTheDocument();
    await waitFor(() => expect(loadMoreRegion()).toHaveAttribute("aria-busy", "true"));
    expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(
      screen.getByText(translateResults("partial", { loaded: 1, total: 2 })),
    ).toBeInTheDocument();
    nextPage.resolve(await json(page([COZY], { page: 2, pagesCount: 2, totalCount: 2 })));
    expect(await screen.findByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
  });

  it("sends one next-page request however often the catalog end re-enters the viewport", async () => {
    const nextPage = deferred<Response>();
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        request.searchParams.get("pageNumber") === "2"
          ? nextPage.promise
          : json(page([SLOW_BURN], { pagesCount: 2, totalCount: 2 })),
    });
    renderTags();
    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    viewport.enterViewport();
    await screen.findByText("Завантажуємо ще...");
    viewport.enterViewport();
    viewport.enterViewport();

    expect(pageRequests("2")).toHaveLength(1);
    nextPage.resolve(await json(page([COZY], { page: 2, pagesCount: 2, totalCount: 2 })));
    expect(await screen.findByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
    expect(pageRequests("2")).toHaveLength(1);
  });

  it("retries a failed next page and appends it", async () => {
    let secondPageAttempts = 0;
    mockTagsApi({
      "GET /api/tags/catalog": (request) => {
        if (request.searchParams.get("pageNumber") !== "2") {
          return json(page([SLOW_BURN], { pagesCount: 2, totalCount: 2 }));
        }
        secondPageAttempts += 1;
        return secondPageAttempts === 1
          ? failure(500)()
          : json(page([COZY], { page: 2, pagesCount: 2, totalCount: 2 }));
      },
    });
    renderTags();

    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    viewport.enterViewport();
    await userEvent.click(await screen.findByRole("button", { name: "Спробувати знову" }));

    expect(await screen.findByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByText(translateResults("total", { count: 2 }))).toBeInTheDocument();
    expect(screen.queryByText("Не вдалося завантажити ще теги.")).not.toBeInTheDocument();
  });

  it("counts accumulated rows against the backend total", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": () =>
        json(page([SLOW_BURN, COZY], { pagesCount: 3, totalCount: 57 })),
    });

    renderTags();

    expect(
      await screen.findByText(translateResults("partial", { loaded: 2, total: 57 })),
    ).toBeInTheDocument();
  });
});

describe("TagsView results line", () => {
  it.each([
    [1, "1 тег"],
    [2, "2 теги"],
    [5, "5 тегів"],
  ])("names %i loaded tags as «%s» above the catalog", async (count, text) => {
    mockTagsApi({
      "GET /api/tags/catalog": () =>
        json(
          page(
            Array.from({ length: count }, (_, index) => ({
              ...COZY,
              id: `tag-${index}`,
              name: `tag ${index}`,
            })),
          ),
        ),
    });

    renderTags();

    await screen.findByRole("heading", { level: 3, name: "tag 0" });
    expect(resultsLineAboveCatalog(text)).toBeInTheDocument();
    expect(within(catalogRegion()).queryByText(text)).not.toBeInTheDocument();
  });
});

describe("TagsView loading and failure states", () => {
  it("keeps the header and shows a catalog skeleton while the first page loads", async () => {
    mockTagsApi({ "GET /api/tags/catalog": () => new Promise<Response>(() => undefined) });

    renderTags();

    expect(await within(catalogRegion()).findByRole("generic", { busy: true })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Теги" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Додати тег" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Пошук тегу")).not.toBeInTheDocument();
  });

  it("announces the first load once, from the toolbar skeleton", async () => {
    mockTagsApi({ "GET /api/tags/catalog": () => new Promise<Response>(() => undefined) });

    renderTags();

    await within(catalogRegion()).findByRole("generic", { busy: true });
    const announcing = screen.getAllByRole("status").filter((status) => status.textContent !== "");
    expect(announcing).toHaveLength(1);
    expect(announcing[0]).toHaveTextContent(RESULTS_COPY.loading);
  });

  it("keeps the catalog usable while the summary is still loading", async () => {
    mockTagsApi({ "GET /api/tags/summary": () => new Promise<Response>(() => undefined) });

    renderTags();

    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Дії з тегом «slow burn»" })).toBeEnabled();
    expect(screen.getByText(translateResults("total", { count: 2 }))).toBeInTheDocument();
  });

  it("keeps the catalog usable without invented counts while facets are loading", async () => {
    mockTagsApi({
      "GET /api/tags/catalog/facets": () => new Promise<Response>(() => undefined),
    });

    renderTags();

    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(await quickFilter("Невикористані")).toHaveTextContent(/^Невикористані$/);
    expect(await quickFilter("Усі")).toHaveTextContent(/^Усі$/);
  });

  it("shows a critical retry state when the first page fails and recovers on retry", async () => {
    let attempts = 0;
    mockTagsApi({
      "GET /api/tags/catalog": () => {
        attempts += 1;
        return attempts === 1 ? failure(500)() : json(page([SLOW_BURN, COZY]));
      },
    });
    renderTags();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Не вдалося завантажити теги")).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole("button", { name: "Спробувати ще раз" }));

    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.queryByText("Не вдалося завантажити теги")).not.toBeInTheDocument();
  });

  it("moves focus to the new retry button when the catalog retry fails again", async () => {
    const { catalog, states } = messages.tags;
    const retryPage = deferred<Response>();
    let attempts = 0;
    mockTagsApi({
      "GET /api/tags/catalog": () => {
        attempts += 1;
        return attempts === 1 ? failure(500)() : retryPage.promise;
      },
    });
    renderTags();
    (await screen.findByRole("button", { name: states.error.retry })).focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: states.error.retry })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 2, name: catalog.title })).toHaveFocus();
    retryPage.resolve(await failure(500)());

    expect(await screen.findByRole("button", { name: states.error.retry })).toHaveFocus();
  });

  it("keeps focus on the catalog heading when the retry loads the tags", async () => {
    const { catalog, states } = messages.tags;
    let attempts = 0;
    mockTagsApi({
      "GET /api/tags/catalog": () => {
        attempts += 1;
        return attempts === 1 ? failure(500)() : json(page([SLOW_BURN, COZY]));
      },
    });
    renderTags();
    (await screen.findByRole("button", { name: states.error.retry })).focus();

    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: catalog.title })).toHaveFocus();
  });

  it("hides the toolbar of a failed first page without criteria", async () => {
    mockTagsApi({ "GET /api/tags/catalog": failure(500) });
    renderTags();

    expect(await screen.findByRole("alert")).toHaveTextContent(messages.tags.states.error.title);
    expect(screen.queryByLabelText("Пошук тегу")).not.toBeInTheDocument();
  });

  it("keeps the rows with one notice when a background catalog refetch fails", async () => {
    let catalogAttempts = 0;
    mockTagsApi({
      "GET /api/tags/catalog": () => {
        catalogAttempts += 1;
        return catalogAttempts === 1 ? json(page([SLOW_BURN, COZY])) : failure(500)();
      },
    });
    const { queryClient } = renderTags();
    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();

    await act(() => queryClient.refetchQueries({ queryKey: ["/api/tags", "catalog"] }));

    expect(screen.getByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(await within(catalogRegion()).findAllByText(messages.common.refetchError)).toHaveLength(
      1,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the same focused search box through a search and a retry after the first page fails", async () => {
    const { states } = messages.tags;
    mockTagsApi({ "GET /api/tags/catalog": failure(500) });
    renderTags("?type=trope");

    expect(await screen.findByRole("button", { name: states.error.retry })).toBeInTheDocument();
    const search = screen.getByLabelText("Пошук тегу");
    await userEvent.click(search);
    await userEvent.type(search, "slow");

    await waitFor(() => expect(catalogSearches().at(-1)).toBe("slow"));
    expect(await screen.findByRole("alert")).toHaveTextContent(states.error.title);
    expect(screen.getByLabelText("Пошук тегу")).toBe(search);
    expect(search).toHaveFocus();
    expect(search).toHaveValue("slow");

    mockTagsApi({ "GET /api/tags/catalog": () => json(page([SLOW_BURN])) });
    await userEvent.click(screen.getByRole("button", { name: states.error.retry }));

    expect(await screen.findByRole("heading", { level: 3, name: "slow burn" })).toBeInTheDocument();
    expect(screen.getByLabelText("Пошук тегу")).toHaveValue("slow");
    const announcing = screen.getAllByRole("status").filter((status) => status.textContent !== "");
    expect(announcing).toHaveLength(1);
    expect(announcing[0]).toHaveTextContent(translateResults("found", { count: 1 }));
  });

  it("keeps the current rows visible and marked busy while new criteria load", async () => {
    const unusedPage = deferred<Response>();
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        request.searchParams.get("filter") === "unused"
          ? unusedPage.promise
          : json(page([SLOW_BURN, COZY])),
    });
    renderTags();
    await screen.findByRole("heading", { level: 3, name: "slow burn" });

    await userEvent.click(await quickFilter("Невикористані"));

    const refreshing = await within(catalogRegion()).findByRole("generic", { busy: true });
    expect(
      within(refreshing).getByRole("heading", { level: 3, name: "slow burn" }),
    ).toBeInTheDocument();
    expect(within(catalogRegion()).getAllByRole("generic", { busy: true })).toHaveLength(1);
    expect(screen.queryByText(RESULTS_COPY.loading)).not.toBeInTheDocument();

    unusedPage.resolve(await json(page([COZY])));

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "slow burn" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
    expect(within(catalogRegion()).queryByRole("generic", { busy: true })).not.toBeInTheDocument();
  });
});

describe("TagsView empty states", () => {
  it("opens the Add dialog from the first-use state", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": () => json(page([])),
      "GET /api/tags/summary": () => json({ ...SUMMARY, totalTagsCount: 0 }),
    });
    renderTags();
    await screen.findByText(messages.tags.states.firstUse.title);

    await userEvent.click(within(catalogRegion()).getByRole("button", { name: "Додати тег" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("hides the tag stats before the first tag", async () => {
    mockFirstUse();
    renderTags();
    await screen.findByText(messages.tags.states.firstUse.title);

    expect(screen.queryByText(messages.tags.summary.cards.totalTags)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.tags.summary.cards.mostUsed)).not.toBeInTheDocument();
  });

  it("hides the four sidebar panels before the first tag", async () => {
    mockFirstUse();
    renderTags();
    await screen.findByText(messages.tags.states.firstUse.title);

    const { sidebar } = messages.tags;
    for (const title of [
      sidebar.attention.title,
      sidebar.structure.title,
      sidebar.usage.title,
      sidebar.palette.title,
    ]) {
      expect(screen.queryByText(title)).not.toBeInTheDocument();
    }
  });

  it("keeps the first-use state the only add-tag action while the summary is still loading", async () => {
    mockTagsApi({
      "GET /api/tags/catalog": () => json(page([])),
      "GET /api/tags/summary": () => new Promise<Response>(() => undefined),
    });
    renderTags();
    await screen.findByText(messages.tags.states.firstUse.title);

    expect(
      screen.getAllByRole("button", { name: messages.tags.states.firstUse.action }),
    ).toHaveLength(1);
  });

  it("leaves the first-use state as the only add-tag action", async () => {
    mockFirstUse();
    renderTags();
    await screen.findByText(messages.tags.states.firstUse.title);

    expect(
      screen.getAllByRole("button", { name: messages.tags.states.firstUse.action }),
    ).toHaveLength(1);
  });

  it("moves focus to the catalog heading when Clear all hides the toolbar before the first tag", async () => {
    mockFirstUse();
    renderTags("?type=trope");
    await screen.findByText(messages.tags.states.firstUse.title);

    const chips = screen.getByRole("group", { name: messages.common.filters.activeLabel });
    await userEvent.click(
      within(chips).getByRole("button", { name: messages.common.filters.clearAll }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 2, name: messages.tags.catalog.title }),
      ).toHaveFocus(),
    );
    expect(screen.queryByLabelText("Пошук тегу")).not.toBeInTheDocument();
  });

  it("shows a contextual empty state whose Clear all resets filters but keeps sort", async () => {
    mockTagsApi({ "GET /api/tags/catalog": () => json(page([])) });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?filter=books&sort=name_asc", (event) => urlUpdates.push(event));

    await screen.findByRole("heading", { name: "Тегів за цими умовами не знайдено" });
    expect(screen.queryByText(messages.tags.states.firstUse.title)).not.toBeInTheDocument();
    expect(screen.queryByText("Усі теги використовуються")).not.toBeInTheDocument();
    await userEvent.click(
      within(catalogRegion()).getByRole("button", {
        name: messages.common.contentState.resetFilters,
      }),
    );

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?sort=name_asc"));
  });

  it("offers only Clear search when a search alone empties the catalog", async () => {
    const { contextualEmpty } = messages.tags.states;
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        json(page(request.searchParams.has("q") ? [] : [SLOW_BURN])),
    });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?q=zzz&sort=name_asc&view=list", (event) => urlUpdates.push(event));

    await screen.findByRole("heading", { name: contextualEmpty.title });
    const catalog = catalogRegion();
    expect(
      within(catalog).queryByRole("button", { name: messages.common.filters.clearAll }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(catalog).getByRole("button", { name: contextualEmpty.clearSearch }),
    );

    await waitFor(() => expect(urlUpdates.at(-1)?.queryString).toBe("?sort=name_asc&view=list"));
    expect(screen.getByLabelText("Пошук тегу")).toHaveFocus();
  });

  it("clears the search and the filters in one update from a combined empty catalog", async () => {
    const { contextualEmpty } = messages.tags.states;
    mockTagsApi({
      "GET /api/tags/catalog": (request) =>
        json(page(request.searchParams.get("filter") === "books" ? [] : [SLOW_BURN])),
    });
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?q=zzz&filter=books&sort=name_asc&view=list", (event) => urlUpdates.push(event));

    await screen.findByRole("heading", { name: contextualEmpty.title });
    const catalog = catalogRegion();
    expect(
      within(catalog).queryByRole("button", { name: contextualEmpty.clearSearch }),
    ).not.toBeInTheDocument();
    const updatesBefore = urlUpdates.length;
    await userEvent.click(
      within(catalog).getByRole("button", { name: messages.common.contentState.clearAllCriteria }),
    );

    await waitFor(() => expect(urlUpdates.length).toBeGreaterThan(updatesBefore));
    expect(urlUpdates.at(updatesBefore)?.queryString).toBe("?sort=name_asc&view=list");
    expect(screen.getByLabelText("Пошук тегу")).toHaveFocus();
  });
});

describe("TagsView mobile overview", () => {
  it("drives the same filter handlers from the Structure and Attention tabs", async () => {
    stubNarrowViewport();
    mockTagsApi();
    const urlUpdates: UrlUpdateEvent[] = [];
    renderTags("?q=cozy", (event) => urlUpdates.push(event));

    await userEvent.click(await screen.findByRole("button", { name: "Огляд тегів" }));
    const panel = await screen.findByRole("dialog", { name: "Огляд тегів" });
    await userEvent.click(await within(panel).findByRole("radio", { name: "Структура" }));
    await userEvent.click(within(panel).getByRole("button", { name: /^Атмосфера/ }));

    await waitFor(() =>
      expect(new URLSearchParams(urlUpdates.at(-1)?.queryString).get("type")).toBe("atmosphere"),
    );

    await userEvent.click(within(panel).getByRole("radio", { name: /^Увага/ }));
    await userEvent.click(within(panel).getByRole("button", { name: /ще не використов/ }));

    await waitFor(() => {
      const params = new URLSearchParams(urlUpdates.at(-1)?.queryString);
      expect(params.get("filter")).toBe("unused");
      expect(params.get("q")).toBe("cozy");
      expect(params.get("type")).toBe("atmosphere");
    });
  });

  it("announces a failed summary in the overview panel through a single alert", async () => {
    const panel = await openOverviewWithFailedSummary();

    const alerts = await within(panel).findAllByRole("alert");

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(messages.common.summaryError.title);
  });

  it("requests the summary again from the overview panel Retry", async () => {
    const panel = await openOverviewWithFailedSummary();
    const retry = await within(panel).findByRole("button", {
      name: messages.common.summaryError.retry,
    });
    expect(requestsTo("GET /api/tags/summary")).toHaveLength(1);

    await userEvent.click(retry);

    await waitFor(() => expect(requestsTo("GET /api/tags/summary")).toHaveLength(2));
  });
});

describe("TagsView mutations refresh the page", () => {
  it("refetches catalog, facets and summary after creating a tag", async () => {
    mockTagsApi({ "POST /api/tags": () => json(createdTag(), 201) });
    renderTags();
    await screen.findByRole("heading", { level: 3, name: "slow burn" });
    await waitFor(() => expect(requestsTo("GET /api/tags/summary")).toHaveLength(1));

    await userEvent.click(screen.getByRole("button", { name: "Додати тег" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Назва тегу"), "found family");
    await userEvent.click(within(dialog).getByRole("button", { name: "Додати тег" }));

    await waitFor(() => expect(aggregateRequestCounts()).toEqual([2, 2, 2]));
  });

  it("closes the Edit dialog and refetches catalog, facets and summary after saving", async () => {
    mockTagsApi({ "PATCH /api/tags/tag-slow-burn": () => json(createdTag()) });
    renderTags();
    await openTagAction("slow burn", "Редагувати");
    await waitFor(() => expect(requestsTo("GET /api/tags/summary")).toHaveLength(1));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/Опис/), " і ще");

    await userEvent.click(within(dialog).getByRole("button", { name: "Зберегти зміни" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(aggregateRequestCounts()).toEqual([2, 2, 2]));
  });

  it("removes the deleted tag once the catalog is refetched", async () => {
    let deleted = false;
    mockTagsApi({
      "DELETE /api/tags/tag-slow-burn": () => {
        deleted = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      },
      "GET /api/tags/catalog": () => json(deleted ? page([COZY]) : page([SLOW_BURN, COZY])),
      "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW),
    });
    renderTags();
    await openTagAction("slow burn", "Видалити тег");
    const dialog = await screen.findByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Видалити тег" });
    await waitFor(() => expect(confirm).toBeEnabled());

    await userEvent.click(confirm);

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { level: 3, name: "slow burn" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 3, name: "cozy" })).toBeInTheDocument();
    expect(resultsLineAboveCatalog(translateResults("total", { count: 1 }))).toBeInTheDocument();
    await waitFor(() => expect(aggregateRequestCounts()).toEqual([2, 2, 2]));
  });
});

describe("TagsView actions menu focus", () => {
  const FOUND_FAMILY: TagCatalogListItem = {
    ...COZY,
    id: "tag-found-family",
    name: "found family",
  };
  const deleteCopy = messages.tags.deleteDialog;

  function menuTrigger(name: string) {
    return screen.getByRole("button", { name: `Дії з тегом «${name}»` });
  }

  function mockDeletion(tagId: string, before: TagCatalogListItem[], after: TagCatalogListItem[]) {
    let deleted = false;
    mockTagsApi({
      [`DELETE /api/tags/${tagId}`]: () => {
        deleted = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      },
      [`GET /api/tags/${tagId}/deletion-preview`]: () => json(PREVIEW),
      "GET /api/tags/catalog": () => json(page(deleted ? after : before)),
    });
  }

  async function confirmDeletion() {
    const dialog = await screen.findByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: deleteCopy.confirm });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  }

  it("names the item actions and the deletion after the tag", async () => {
    mockTagsApi({ "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW) });
    renderTags();

    await userEvent.click(await screen.findByRole("button", { name: "Дії з тегом «slow burn»" }));

    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual([
      "Редагувати",
      "Видалити тег",
    ]);
  });

  it("says the tag is removed from every book and character before it is deleted", async () => {
    mockTagsApi({ "GET /api/tags/tag-slow-burn/deletion-preview": () => json(PREVIEW) });
    renderTags();

    await openTagAction("slow burn", "Видалити тег");

    expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
      deleteCopy.scope.replace("{name}", "slow burn"),
    );
  });

  it("focuses the name field when the edit dialog opens", async () => {
    mockTagsApi();
    renderTags();

    await openTagAction("slow burn", "Редагувати");

    const dialog = await screen.findByRole("dialog", { name: "Редагувати тег" });
    await waitFor(() => expect(within(dialog).getByLabelText("Назва тегу")).toHaveFocus());
  });

  it("returns focus to the same tag's menu when the deletion is cancelled", async () => {
    mockDeletion("tag-found-family", [SLOW_BURN, FOUND_FAMILY, COZY], [SLOW_BURN, COZY]);
    renderTags();

    await openTagAction("found family", "Видалити тег");
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(menuTrigger("found family")).toHaveFocus());
    expect(requestsTo("DELETE /api/tags/tag-found-family")).toHaveLength(0);
  });

  it("returns focus to the same tag's menu when the edit is dismissed with Escape", async () => {
    mockTagsApi({ "GET /api/tags/catalog": () => json(page([SLOW_BURN, FOUND_FAMILY, COZY])) });
    renderTags();

    await openTagAction("found family", "Редагувати");
    await screen.findByRole("dialog", { name: "Редагувати тег" });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(menuTrigger("found family")).toHaveFocus());
  });

  it("moves focus to the next tag's menu after a tag from the middle is deleted", async () => {
    mockDeletion("tag-found-family", [SLOW_BURN, FOUND_FAMILY, COZY], [SLOW_BURN, COZY]);
    renderTags();

    await openTagAction("found family", "Видалити тег");
    await confirmDeletion();

    await waitFor(() => expect(menuTrigger("cozy")).toHaveFocus());
  });

  it("moves focus to the previous tag's menu after the last tag in the list is deleted", async () => {
    mockDeletion("tag-cozy", [SLOW_BURN, COZY], [SLOW_BURN]);
    renderTags();

    await openTagAction("cozy", "Видалити тег");
    await confirmDeletion();

    await waitFor(() => expect(menuTrigger("slow burn")).toHaveFocus());
  });

  it("moves focus to the catalog heading after the only tag is deleted", async () => {
    mockDeletion("tag-cozy", [COZY], []);
    renderTags();

    await openTagAction("cozy", "Видалити тег");
    await confirmDeletion();

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 2, name: messages.tags.catalog.title }),
      ).toHaveFocus(),
    );
  });
});

function aggregateRequestCounts(): number[] {
  return ["GET /api/tags/catalog", "GET /api/tags/catalog/facets", "GET /api/tags/summary"].map(
    (key) => requestsTo(key).length,
  );
}

function catalogList() {
  return within(catalogRegion()).getByRole("list");
}

function catalogRegion() {
  return screen.getByRole("region", { name: "Каталог тегів" });
}

function catalogSearches(): string[] {
  return requestsTo("GET /api/tags/catalog").flatMap((request) => {
    const q = request.searchParams.get("q");
    return q === null ? [] : [q];
  });
}

function createdTag() {
  return {
    color: "parchment",
    createdAt: "2026-09-23T10:00:00.000Z",
    description: null,
    id: "tag-new",
    lastUsedAt: null,
    name: "found family",
    normalizedName: "found family",
    type: "custom",
    updatedAt: "2026-09-23T10:00:00.000Z",
  };
}

function deferred<TValue>() {
  let resolve: (value: TValue) => void = () => undefined;
  const promise = new Promise<TValue>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function failure(status: number) {
  return () => Promise.resolve(new Response(JSON.stringify({ message: "boom" }), { status }));
}

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function loadMoreRegion(): HTMLElement | undefined {
  return screen
    .queryAllByRole("status")
    .find(
      (region) => region.getAttribute("aria-live") === "polite" && region.hasAttribute("aria-busy"),
    );
}

function mockFirstUse() {
  mockTagsApi({
    "GET /api/tags/catalog": () => json(page([])),
    "GET /api/tags/summary": () =>
      json({
        ...SUMMARY,
        colorCounts: {
          forest: 0,
          honey: 0,
          lavender: 0,
          parchment: 0,
          rose: 0,
          sage: 0,
          sky: 0,
          terracotta: 0,
        },
        taggedBooksCount: 0,
        taggedCharactersCount: 0,
        totalTagsCount: 0,
        typeCounts: { atmosphere: 0, character: 0, custom: 0, format: 0, theme: 0, trope: 0 },
        usageDistribution: { booksOnly: 0, both: 0, charactersOnly: 0, unused: 0 },
      }),
  });
}

function mockTagsApi(overrides: Record<string, Reply> = {}) {
  const handlers: Record<string, Reply> = {
    "GET /api/tags/catalog": () => json(page([SLOW_BURN, COZY])),
    "GET /api/tags/catalog/facets": () => json(FACETS),
    "GET /api/tags/summary": () => json(SUMMARY),
    ...overrides,
  };

  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      const method = init?.method ?? "GET";
      const request: RecordedRequest = {
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
        method,
        path: url.pathname,
        searchParams: url.searchParams,
      };
      requests.push(request);
      const handler = handlers[`${method} ${url.pathname}`];
      return handler === undefined ? failure(404)() : handler(request);
    }),
  );
}

async function openOverviewWithFailedSummary() {
  const { panel } = messages.tags.summary;
  stubNarrowViewport();
  mockTagsApi({ "GET /api/tags/summary": failure(500) });
  renderTags();
  await userEvent.click(await screen.findByRole("button", { name: panel.trigger }));
  return screen.findByRole("dialog", { name: panel.title });
}

async function openTagAction(name: string, action: "Видалити тег" | "Редагувати") {
  await userEvent.click(await screen.findByRole("button", { name: `Дії з тегом «${name}»` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: action }));
}

function page(
  items: TagCatalogListItem[],
  overrides: Partial<PaginatedTagCatalog> = {},
): PaginatedTagCatalog {
  return {
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: items.length,
    ...overrides,
  };
}

function pageRequests(pageNumber: string): RecordedRequest[] {
  return requestsTo("GET /api/tags/catalog").filter(
    (request) => request.searchParams.get("pageNumber") === pageNumber,
  );
}

function productionLikeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { gcTime: 300_000, retry: false, staleTime: 30_000 },
    },
  });
}

function quickFilter(label: string) {
  return screen.findByRole("radio", { name: new RegExp(`^${label}`) });
}

function renderTags(
  searchParams = "",
  onUrlUpdate?: OnUrlUpdateFunction,
  queryClient?: QueryClient,
) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <TagsView />
    </NuqsTestingAdapter>,
    { queryClient },
  );
}

function requestsTo(key: string): RecordedRequest[] {
  return requests.filter((request) => `${request.method} ${request.path}` === key);
}

function resultsLineAboveCatalog(text: string): HTMLElement {
  const [line, ...rest] = screen
    .getAllByText(text)
    .filter(
      (element) =>
        element.compareDocumentPosition(catalogRegion()) === Node.DOCUMENT_POSITION_FOLLOWING,
    );
  if (line === undefined || rest.length > 0) {
    throw new Error(`Expected one results line above the catalog: ${text}`);
  }
  return line;
}

async function settle<TValue>(start: () => Promise<TValue>): Promise<TValue> {
  const work = start();
  let done = false;
  void work.finally(() => {
    done = true;
  });
  while (!done) await act(() => vi.advanceTimersByTimeAsync(0));
  return work;
}

function signInAs(userId: string) {
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => userId,
    refresh: () => Promise.resolve("token"),
  });
}

function stubNarrowViewport() {
  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: vi.fn(),
    matches: false,
    media,
    removeEventListener: vi.fn(),
  }));
}

function tagItem(name: string): HTMLElement {
  const item = within(catalogList())
    .getAllByRole("listitem")
    .find((candidate) => within(candidate).queryByRole("heading", { level: 3, name }) !== null);
  if (item === undefined) throw new Error(`No catalog item for ${name}`);
  return item;
}
