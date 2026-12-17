import type { ComponentProps } from "react";

import { NextIntlClientProvider, useTranslations } from "next-intl";
import { describe, expect, it } from "vitest";

import enMessages from "@/messages/en.json";
import ukMessages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { CollectionResultCounts, CollectionResultsLabels } from "./collection-results-status";

import { CollectionResultsStatus } from "./collection-results-status";

const RESULTS_COPY = ukMessages.common.collection.results;
const PAUSED_COPY = ukMessages.common.contentState.paused;
const CLEAR_ALL = ukMessages.common.filters.clearAll;
const CATALOGS = { en: enMessages, uk: ukMessages } as const;

const TEST_LABELS: CollectionResultsLabels = {
  found: (count) => `знайдено ${count}`,
  foundPartial: ({ loaded, total }) => `показано ${loaded} з ${total} знайдених`,
  partial: ({ loaded, total }) => `показано ${loaded} з ${total}`,
  total: (count) => `усього ${count}`,
};

type LibraryResultsCase = {
  counts: CollectionResultCounts;
  hasCriteria: boolean;
  locale: keyof typeof CATALOGS;
};

function announced(): string {
  return screen.getByRole("status").textContent ?? "";
}

function LibraryResults({ counts, hasCriteria }: Omit<LibraryResultsCase, "locale">) {
  const t = useTranslations("books.library");

  return (
    <CollectionResultsStatus
      counts={counts}
      hasCriteria={hasCriteria}
      labels={{
        found: (count) => t("results.found", { count }),
        foundPartial: ({ loaded, total }) => t("results.foundPartial", { loaded, total }),
        partial: ({ loaded, total }) => t("results.partial", { loaded, total }),
        total: (count) => t("results.total", { count }),
      }}
      status="ready"
    />
  );
}

function libraryResults({ counts, hasCriteria, locale }: LibraryResultsCase) {
  return (
    <NextIntlClientProvider locale={locale} messages={CATALOGS[locale]}>
      <LibraryResults counts={counts} hasCriteria={hasCriteria} />
    </NextIntlClientProvider>
  );
}

function resultsStatus(props: Partial<ComponentProps<typeof CollectionResultsStatus>>) {
  return (
    <CollectionResultsStatus
      counts={{}}
      hasCriteria={false}
      labels={TEST_LABELS}
      status="ready"
      {...props}
    />
  );
}

function statusSpinner() {
  return screen.getByRole("status").querySelector("svg");
}

describe("CollectionResultsStatus counts", () => {
  it.each([
    {
      counts: { baseTotal: 12, loadedCount: 12 },
      hasCriteria: false,
      scenario: "the full total of a collection without criteria",
      text: "усього 12",
    },
    {
      counts: { baseTotal: 250, loadedCount: 24 },
      hasCriteria: false,
      scenario: "the loaded share of a total without criteria",
      text: "показано 24 з 250",
    },
    {
      counts: { baseTotal: 48, filteredTotal: 2, loadedCount: 2 },
      hasCriteria: true,
      scenario: "the filtered total, not the base total, once every match is loaded",
      text: "знайдено 2",
    },
    {
      counts: { baseTotal: 250, filteredTotal: 57, loadedCount: 24 },
      hasCriteria: true,
      scenario: "the loaded share of the filtered total",
      text: "показано 24 з 57 знайдених",
    },
    {
      counts: { baseTotal: 48, filteredTotal: 0, loadedCount: 0 },
      hasCriteria: true,
      scenario: "the common nothing-found text for a filtered zero",
      text: RESULTS_COPY.empty,
    },
    {
      counts: { loadedCount: 40 },
      hasCriteria: false,
      scenario: "only the loaded count when no total is known",
      text: "усього 40",
    },
    {
      counts: { baseTotal: 48, loadedCount: 7 },
      hasCriteria: true,
      scenario: "only the loaded count when no filtered total is known",
      text: "усього 7",
    },
  ])("announces $scenario", ({ counts, hasCriteria, text }) => {
    renderWithProviders(resultsStatus({ counts, hasCriteria }));

    expect(announced()).toBe(text);
  });
});

describe("CollectionResultsStatus states", () => {
  it("announces the initial load without any count", () => {
    renderWithProviders(resultsStatus({ status: "loading" }));

    expect(announced()).toBe(RESULTS_COPY.loading);
  });

  it("politely announces the wait for a connection instead of any count", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 48, filteredTotal: 15, loadedCount: 15 },
        hasCriteria: true,
        status: "paused",
      }),
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(PAUSED_COPY);
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).not.toHaveAttribute("aria-busy");
  });

  it("announces an update instead of the stale count when the criteria change", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 48, filteredTotal: 15, loadedCount: 15 },
        hasCriteria: true,
        status: "updating",
      }),
    );

    expect(announced()).toBe(RESULTS_COPY.updating);
  });

  it("keeps the last count while the same criteria refresh", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 12, loadedCount: 12 },
        status: "refreshing",
      }),
    );

    expect(announced()).toBe("усього 12");
  });

  it("spins a hidden spinner beside the kept count while the same criteria refresh", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 12, loadedCount: 12 },
        status: "refreshing",
      }),
    );

    expect(announced()).toBe("усього 12");
    expect(statusSpinner()).toHaveClass("animate-spin");
    expect(statusSpinner()).toHaveAttribute("aria-hidden", "true");
  });

  it("marks its one status region busy while the same criteria refresh", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 12, loadedCount: 12 },
        status: "refreshing",
      }),
    );

    const statuses = screen.getAllByRole("status");
    expect(statuses).toHaveLength(1);
    expect(statuses[0]).toHaveAttribute("aria-busy", "true");
  });

  it.each(["ready", "updating", "loading", "paused", "error"] as const)(
    "shows no spinner while %s",
    (status) => {
      renderWithProviders(
        resultsStatus({
          counts: { baseTotal: 12, loadedCount: 12 },
          status,
        }),
      );

      expect(statusSpinner()).not.toBeInTheDocument();
    },
  );

  it("shows no number at all, not even zero, for an error with no known count", () => {
    renderWithProviders(resultsStatus({ hasCriteria: true, status: "error" }));

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("keeps a known count through an error", () => {
    renderWithProviders(
      resultsStatus({
        counts: { baseTotal: 12, loadedCount: 12 },
        status: "error",
      }),
    );

    expect(announced()).toBe("усього 12");
  });
});

describe("CollectionResultsStatus live region", () => {
  it("announces the secondary units with the count and leaves the action outside", () => {
    renderWithProviders(
      resultsStatus({
        action: <button type="button">{CLEAR_ALL}</button>,
        counts: { baseTotal: 3, loadedCount: 3 },
        secondaryStatus: <span>12 замовлень</span>,
      }),
    );

    const status = screen.getByRole("status");
    expect(within(status).getByText("12 замовлень")).toBeInTheDocument();
    expect(within(status).queryByRole("button", { name: CLEAR_ALL })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: CLEAR_ALL })).toBeInTheDocument();
  });

  it("speaks through exactly one polite status region", () => {
    renderWithProviders(
      resultsStatus({
        action: <button type="button">{CLEAR_ALL}</button>,
        counts: { baseTotal: 3, loadedCount: 3 },
        secondaryStatus: <span>12 замовлень</span>,
      }),
    );

    const statuses = screen.getAllByRole("status");
    expect(statuses).toHaveLength(1);
    expect(statuses[0]).toHaveAttribute("aria-live", "polite");
  });
});

describe("CollectionResultsStatus plural forms of the library labels", () => {
  it.each([
    { count: 1, locale: "uk", text: "1 книга" },
    { count: 2, locale: "uk", text: "2 книги" },
    { count: 5, locale: "uk", text: "5 книг" },
    { count: 21, locale: "uk", text: "21 книга" },
    { count: 1, locale: "en", text: "1 book" },
    { count: 2, locale: "en", text: "2 books" },
    { count: 5, locale: "en", text: "5 books" },
    { count: 21, locale: "en", text: "21 books" },
  ] as const)("writes a total of $count in $locale as «$text»", ({ count, locale, text }) => {
    renderWithProviders(
      libraryResults({
        counts: { baseTotal: count, loadedCount: count },
        hasCriteria: false,
        locale,
      }),
    );

    expect(announced()).toBe(text);
  });

  it.each([
    { count: 1, locale: "uk", text: "Знайдено 1 книгу" },
    { count: 2, locale: "uk", text: "Знайдено 2 книги" },
    { count: 5, locale: "uk", text: "Знайдено 5 книг" },
    { count: 21, locale: "uk", text: "Знайдено 21 книгу" },
    { count: 1, locale: "en", text: "Found 1 book" },
    { count: 2, locale: "en", text: "Found 2 books" },
    { count: 5, locale: "en", text: "Found 5 books" },
    { count: 21, locale: "en", text: "Found 21 books" },
  ] as const)("writes $count found in $locale as «$text»", ({ count, locale, text }) => {
    renderWithProviders(
      libraryResults({
        counts: { baseTotal: 300, filteredTotal: count, loadedCount: count },
        hasCriteria: true,
        locale,
      }),
    );

    expect(announced()).toBe(text);
  });

  it.each([
    {
      counts: { baseTotal: 250, loadedCount: 24 },
      hasCriteria: false,
      locale: "uk",
      text: "Показано 24 з 250 книг",
    },
    {
      counts: { baseTotal: 250, filteredTotal: 57, loadedCount: 24 },
      hasCriteria: true,
      locale: "uk",
      text: "Показано 24 з 57 знайдених книг",
    },
    {
      counts: { baseTotal: 250, loadedCount: 24 },
      hasCriteria: false,
      locale: "en",
      text: "Showing 24 of 250 books",
    },
    {
      counts: { baseTotal: 250, filteredTotal: 57, loadedCount: 24 },
      hasCriteria: true,
      locale: "en",
      text: "Showing 24 of 57 matching books",
    },
  ] as const)("writes a partial count in $locale as «$text»", (partialCase) => {
    renderWithProviders(libraryResults(partialCase));

    expect(announced()).toBe(partialCase.text);
  });
});
