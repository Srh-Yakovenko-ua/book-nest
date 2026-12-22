import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { linkSavedToast } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { seriesKeys } from "../api/series-keys";
import { useUpdateSeries } from "../api/use-update-series";
import { makeSeriesDetailsView, makeSeriesView } from "../model/series.fixtures";
import { SeriesDetails } from "./series-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const SERIES_ID = "series-1";
const SERIES_NAME = "Емпіреї";
const OUTSIDE_ACTION = "Пошук у шапці";

const common = messages.common;
const states = messages.series.details.states;

const ILLUSTRATION = {
  error: "error-generic.png",
  notFound: "error-not-found.png",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let detailStatus: number;

function deferredDetail(status: number) {
  let answer: () => void = () => undefined;
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  fetchMock.mockImplementation((input) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname !== `/api/series/${SERIES_ID}`) return reply(input);
    detailStatus = status;
    return answered.then(() => reply(input));
  });
  return { answer };
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function renderSeriesDetails() {
  return renderWithProviders(
    <NuqsTestingAdapter>
      <SeriesDetails id={SERIES_ID} />
    </NuqsTestingAdapter>,
  );
}

function reply(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(String(input), "http://localhost");
  if (init?.method === "PATCH") return json(makeSeriesView({ id: SERIES_ID, name: SERIES_NAME }));
  if (pathname === `/api/series/${SERIES_ID}`) {
    if (detailStatus !== 200) return json({ message: "boom" }, detailStatus);
    return json(makeSeriesDetailsView({ id: SERIES_ID, name: SERIES_NAME }));
  }
  if (pathname.startsWith("/api/genres")) return json([]);
  return json({});
}

function SaveSeriesProbe() {
  const updateSeries = useUpdateSeries(SERIES_ID);
  return (
    <button
      onClick={() =>
        updateSeries.mutate(
          { name: SERIES_NAME },
          {
            onSuccess: (updated) =>
              linkSavedToast({ toastId: toast.success(SERIES_NAME), write: updated }),
          },
        )
      }
    >
      save series
    </button>
  );
}

beforeEach(() => {
  detailStatus = 200;
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SeriesDetails", () => {
  it("keeps the loaded series and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderSeriesDetails();
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 500;
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: seriesKeys.detail(SERIES_ID) }),
    );

    expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: SERIES_NAME })).toBeInTheDocument();
  });

  it("says once that a series was saved when only its refresh failed", async () => {
    vi.mocked(toast.success).mockReturnValueOnce("saved-series");
    renderWithProviders(
      <NuqsTestingAdapter>
        <SeriesDetails id={SERIES_ID} />
        <SaveSeriesProbe />
      </NuqsTestingAdapter>,
    );
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 500;
    await userEvent.click(screen.getByRole("button", { name: "save series" }));

    expect(await screen.findByText(common.savedNotRefreshed)).toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
    await waitFor(() => expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith("saved-series"));
  });

  it("moves focus to the series title when a retried first load succeeds", async () => {
    detailStatus = 500;
    renderSeriesDetails();
    await screen.findByRole("heading", { name: states.errorTitle });

    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(await screen.findByRole("heading", { level: 1, name: SERIES_NAME })).toHaveFocus();
  });

  it("moves focus to the not-found title once a retried first load returns 404 and announces it once", async () => {
    detailStatus = 500;
    renderSeriesDetails();
    await screen.findByRole("heading", { name: states.errorTitle });
    expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");

    detailStatus = 404;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(
      await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
    ).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    { outcome: "not found", status: 404, title: states.notFoundTitle },
    { outcome: "loaded", status: 200, title: SERIES_NAME },
  ])(
    "leaves focus where the reader moved it while a retried first load turned $outcome",
    async ({ status, title }) => {
      detailStatus = 500;
      renderWithProviders(
        <NuqsTestingAdapter>
          <button type="button">{OUTSIDE_ACTION}</button>
          <SeriesDetails id={SERIES_ID} />
        </NuqsTestingAdapter>,
      );
      await screen.findByRole("heading", { name: states.errorTitle });
      const retry = deferredDetail(status);

      await userEvent.click(screen.getByRole("button", { name: common.retry }));
      const outside = screen.getByRole("button", { name: OUTSIDE_ACTION });
      await userEvent.click(outside);
      await act(async () => retry.answer());

      expect(await screen.findByRole("heading", { level: 1, name: title })).not.toHaveFocus();
      expect(outside).toHaveFocus();
    },
  );

  it("announces the not-found state when the reader keeps focus elsewhere", async () => {
    detailStatus = 500;
    renderWithProviders(
      <NuqsTestingAdapter>
        <button type="button">{OUTSIDE_ACTION}</button>
        <SeriesDetails id={SERIES_ID} />
      </NuqsTestingAdapter>,
    );
    await screen.findByRole("heading", { name: states.errorTitle });
    const retry = deferredDetail(404);

    await userEvent.click(screen.getByRole("button", { name: common.retry }));
    await userEvent.click(screen.getByRole("button", { name: OUTSIDE_ACTION }));
    await act(async () => retry.answer());

    expect(await screen.findByRole("alert")).toHaveTextContent(states.notFoundTitle);
  });

  it("replaces the loaded series with the not-found state when a refetch returns 404", async () => {
    const { queryClient } = renderSeriesDetails();
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 404;
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: seriesKeys.detail(SERIES_ID) }),
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: SERIES_NAME })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");
    expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
  });

  it.each([400, 403])(
    "shows the unavailable state without a retry when the first load returns %i",
    async (status) => {
      detailStatus = status;
      renderSeriesDetails();

      expect(
        await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");
      expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    },
  );
});

describe("SeriesDetails illustrations", () => {
  it("shows the not-found art when the first load returns 404", async () => {
    detailStatus = 404;
    renderSeriesDetails();

    await screen.findByRole("heading", { name: states.notFoundTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.notFound),
    );
  });

  it("shows the generic error art when the first load fails", async () => {
    detailStatus = 500;
    renderSeriesDetails();

    await screen.findByRole("heading", { name: states.errorTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.error),
    );
  });
});
